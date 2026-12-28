import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, clientIp, rateKey } from "@/lib/rateLimit";
import { background } from "@/lib/background";
import { ROOM_CODE, accountOf, calledRoom, firstName, no, note, peopleOf, signInFirst, tellRoom, yes, type RoomRow } from "@/lib/rooms";
import { stoppedFor } from "@/lib/screenWords";

/*
 * Joining a group by its link (0123).
 *
 * GET ?code=   what the link leads to: the group's name and how many are in it
 * POST         join it: { code, name? }, free, because one person pays for all
 *
 * The code is 96 random bits, so holding it is the invitation. What it shows
 * before somebody joins is the name and a count, never who is inside.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code") ?? "";
  if (!ROOM_CODE.test(code)) return no(404, "That link doesn't lead to a group.", "no_room");
  const ip = clientIp(req);
  if (ip && !(await allow(rateKey("rooms:peek", ip), 3600, 120))) return no(429, "Give it a few minutes, then try the link again.");
  const db = createFreshServiceClient();
  const me = await accountOf(req);
  const { data } = await db.from("rooms").select("id, name, lifespan, event_date, archived_at, max_members").eq("code", code).eq("kind", "group").maybeSingle();
  const room = data as Pick<RoomRow, "id" | "name" | "lifespan" | "event_date" | "archived_at" | "max_members"> | null;
  if (!room) return no(404, "That link doesn't lead to a group any more. Ask for a new one.", "no_room");
  const [{ count }, { data: mine }, { data: paid }, profile] = await Promise.all([
    db.from("room_members").select("user_id", { count: "exact", head: true }).eq("room_id", room.id),
    me ? db.from("room_members").select("role").eq("room_id", room.id).eq("user_id", me).maybeSingle() : Promise.resolve({ data: null }),
    db.rpc("room_is_paid", { p_room: room.id }),
    me ? db.from("profiles").select("display_name").eq("id", me).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const people = count ?? 0;
  return yes({
    // The start of its id, which opens nothing: the app gives the group its colour from it.
    group: { name: room.name, mark: room.id.slice(0, 8), lifespan: room.lifespan, event_date: room.event_date, people },
    // In it already: the app opens it instead of asking.
    room: mine ? room.id : null,
    signedIn: Boolean(me),
    // Nobody has a name to be known by until they set one, so the app asks for it here.
    needsName: Boolean(me) && !(profile.data as { display_name: string | null } | null)?.display_name?.trim(),
    blocked: room.archived_at ? "archived" : !paid ? "unpaid" : people >= room.max_members ? "full" : null,
  });
}

const Body = z.object({ code: z.string().regex(ROOM_CODE), name: z.string().trim().min(1).max(40).optional() });

const WHY: Record<string, string> = {
  no_room: "That link doesn't lead to a group any more. Ask for a new one.",
  archived: "This group has been put away, so nobody new can join.",
  unpaid: "This group's plan has stopped, so nobody new can join until somebody in it starts one.",
  full: "This group is full.",
};

export async function POST(req: Request) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, WHY.no_room, "no_room");
  if (!(await allow(rateKey("rooms:join", me), 3600, 20))) return no(429, "That's a lot of groups in a short time. Try again later.");
  const db = createFreshServiceClient();

  // A name to be known by, kept on the profile. Only when there is none: joining never renames anybody.
  const { data: profile } = await db.from("profiles").select("display_name").eq("id", me).maybeSingle();
  let called = (profile as { display_name: string | null } | null)?.display_name?.trim() ?? "";
  if (!called) {
    if (!parsed.data.name) return no(400, "What should the group call you?", "name");
    if (stoppedFor(parsed.data.name)) return no(400, "That name has words we don't allow. Try another.", "name");
    called = parsed.data.name;
    const { data: saved } = await db.from("profiles").update({ display_name: called }).eq("id", me).select("id");
    if (!saved?.length) return no(500, "Your name didn't save. Try again.");
  }

  const { data, error } = await db.rpc("room_join", { p_code: parsed.data.code, p_user: me });
  const row = (Array.isArray(data) ? data[0] : data) as { room: string | null; outcome: string } | undefined;
  if (error || !row) {
    console.error("could not join a group", error?.message);
    return no(500, "That didn't go through. Try again.");
  }
  if (row.outcome === "already") return yes({ id: row.room, joined: false });
  if (row.outcome !== "joined") return no(row.outcome === "no_room" ? 404 : 409, WHY[row.outcome] ?? WHY.no_room, row.outcome);

  const [{ data: joined }, { count }] = await Promise.all([
    db.from("rooms").select("id, name").eq("id", row.room!).maybeSingle(),
    db.from("room_members").select("user_id", { count: "exact", head: true }).eq("room_id", row.room!),
  ]);
  const room = (joined as { id: string; name: string | null } | null) ?? { id: row.room!, name: null };
  await note(db, room.id, `${called} joined ${calledRoom(room)}`, "joined", [me]);
  await background(async () => {
    const who = firstName((await peopleOf(db, [me])).get(me)?.name ?? called);
    // Whoever made the group is waiting for this; to everybody else it is a line in the chat.
    await tellRoom(db, room, me, count && count > 1 ? `That makes ${count} of you. Say hello.` : "Say hello.", "owner", `${who} joined ${calledRoom(room)}`);
  });
  return yes({ id: row.room, joined: true });
}
