import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { ROOMS_PER_PLAN, accountOf, firstName, groupPlanOf, newRoomCode, no, roomsLive, signInFirst, yes } from "@/lib/rooms";
import { stoppedFor } from "@/lib/screenWords";

/*
 * Group chats (0123; src/lib/rooms.ts).
 *
 * GET   the caller's groups, newest talk first, and their group plan
 * POST  a new group: { name, lifespan, event_date? }
 */
export const dynamic = "force-dynamic";

interface Listed {
  id: string;
  name: string;
  lifespan: "permanent" | "temporary";
  event_date: string | null;
  archived_at: string | null;
  last_message_at: string;
  role: string;
  muted: boolean;
  paid: boolean;
  i_pay: boolean;
  members: number;
  unread: number;
  last_kind: string | null;
  last_body: string | null;
  last_user: string | null;
  last_name: string | null;
  last_status: string | null;
}

/** The last thing said, in one line, as the list shows it. */
function preview(r: Listed, me: string, sent: Map<string, string>): string {
  if (!r.last_kind) return "Nobody has said anything yet";
  if (r.last_status === "removed") return "A message was taken away";
  if (r.last_status === "held") return "A message is being checked";
  if (r.last_status === "pending") return "Duro is answering…";
  const who = r.last_user === me ? "You" : r.last_user ? firstName(r.last_name ?? "") : "Duro";
  const said = (r.last_body ?? "").replace(/[*_]{1,2}/g, "").replace(/\s+/g, " ").trim();
  if (r.last_kind === "system") return said;
  if (r.last_kind === "poll") return `${who} asked: ${said}`;
  if (r.last_kind === "plan") return `${who} ${r.last_user ? "shared" : "made"} a plan: ${said}`;
  return said ? `${who}: ${said}` : `${who} sent ${sent.get(r.id) ?? "something to look at"}`;
}

/** A place, event or film sent without a word leaves nothing to preview, so it is looked up by name. */
async function sentWithoutWords(db: SupabaseClient, rooms: Listed[]): Promise<Map<string, string>> {
  const quiet = rooms.filter((r) => r.last_kind === "text" && r.last_status === "visible" && !r.last_body?.trim());
  if (!quiet.length) return new Map();
  const { data } = await db
    .from("room_messages")
    .select("room_id, user_id, meta")
    .in("room_id", quiet.map((r) => r.id))
    .eq("kind", "text")
    .eq("status", "visible")
    .eq("body", "")
    .order("id", { ascending: false })
    .limit(200);
  const names = new Map<string, string>();
  for (const m of (data ?? []) as { room_id: string; user_id: string | null; meta: { cards?: { title?: string }[] } }[]) {
    const title = m.meta.cards?.[0]?.title;
    if (title && !names.has(m.room_id) && quiet.some((r) => r.id === m.room_id && r.last_user === m.user_id)) names.set(m.room_id, title);
  }
  return names;
}

export async function GET(req: Request) {
  const me = await accountOf(req);
  // Without an account there is one thing to know: whether groups are open, so that Home can offer them.
  if (!me) return yes({ open: roomsLive(), plan: null, rooms: [] });
  const db = createFreshServiceClient();
  const [{ data, error }, plan] = await Promise.all([db.rpc("rooms_for", { p_user: me }), groupPlanOf(db, me)]);
  // Before 0123 has run there is nothing to list, and nothing to say about it.
  if (error) return yes({ open: false, rooms: [], plan });
  const rooms = (data ?? []) as Listed[];
  const sent = await sentWithoutWords(db, rooms);
  return yes({
    // Whether the app shows groups at all (roomsLive). A plan or a place in a group is a way in before then.
    open: roomsLive() || plan.active || rooms.length > 0,
    plan,
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      lifespan: r.lifespan,
      event_date: r.event_date,
      archived: Boolean(r.archived_at),
      at: r.last_message_at,
      role: r.role,
      muted: r.muted,
      paid: r.paid,
      pays: r.i_pay,
      people: r.members,
      unread: r.unread,
      last: preview(r, me, sent),
    })),
  });
}

const Body = z.object({
  name: z.string().trim().min(1).max(50),
  lifespan: z.enum(["permanent", "temporary"]),
  event_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export async function POST(req: Request) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, "Give the group a name, up to 50 letters.");
  const { name, lifespan } = parsed.data;
  if (stoppedFor(name)) return no(400, "That name has words we don't allow. Try another.");
  const day = lifespan === "temporary" ? (parsed.data.event_date ?? null) : null;
  // Accra keeps GMT all year: its today is the server's.
  if (day && day < new Date().toISOString().slice(0, 10)) return no(400, "That day has already passed.");
  if (!(await allow(rateKey("rooms:create", me), 86_400, 10))) return no(429, "That's a lot of new groups for one day. Try again tomorrow.");

  const db = createFreshServiceClient();
  const plan = await groupPlanOf(db, me);
  if (!plan.active) return no(402, "Starting a group needs the group plan. One person pays, and everybody you invite joins free.", "group_plan");
  const { data: id, error } = await db.rpc("room_create", { p_user: me, p_name: name, p_lifespan: lifespan, p_event_date: day, p_code: newRoomCode(), p_limit: ROOMS_PER_PLAN });
  if (error) {
    console.error("could not make a group", error.message);
    return no(500, "That didn't save. Try again.");
  }
  if (!id) return no(409, `Your group plan covers ${ROOMS_PER_PLAN} groups at a time. Archive one to start another.`, "plan_full");
  return yes({ id });
}
