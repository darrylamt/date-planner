import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { shortDate } from "@/lib/format";
import {
  MESSAGE_COLUMNS,
  PAGE,
  PLAN_STOPPED,
  ROOMS_PER_PLAN,
  ROOM_QUESTIONS,
  accountOf,
  blockedBy,
  calledRoom,
  groupPlanOf,
  newRoomCode,
  no,
  notInRoom,
  note,
  peopleOf,
  pinsOf,
  questionsAsked,
  roomLink,
  runsIt,
  seatIn,
  signInFirst,
  yes,
  type MessageRow,
  type Role,
} from "@/lib/rooms";
import { stoppedFor } from "@/lib/screenWords";

/*
 * One group (0123).
 *
 * GET   all of it: who is in it, the last fifty messages, its plans, what is pinned;
 *       ?brief=1 leaves the messages out, for a phone that is holding them
 * POST  one action. For whoever runs it: rename, when, keep, new_link,
 *       archive, unarchive. For anybody in it: read, mute, leave, pay
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const db = createFreshServiceClient();
  const seat = await seatIn(db, params.id, me);
  if (!seat) return notInRoom();
  const { room } = seat;
  // Asked after a note ("Kofi joined"), by every phone in the group at once.
  const brief = new URL(req.url).searchParams.get("brief") === "1";

  const [{ data: memberRows }, hidden, { data: messageRows }, { data: planRows }, { data: paid }, asked, pinned] = await Promise.all([
    db.from("room_members").select("user_id, role, joined_at").eq("room_id", room.id).order("joined_at"),
    blockedBy(db, me),
    brief ? Promise.resolve({ data: [] }) : db.from("room_messages").select(MESSAGE_COLUMNS).eq("room_id", room.id).order("id", { ascending: false }).limit(PAGE + 1),
    db
      .from("room_plans")
      .select("id, message_id, chosen, created_at, room_messages(user_id, meta, status)")
      .eq("room_id", room.id)
      .order("created_at", { ascending: false })
      .limit(40),
    db.rpc("room_is_paid", { p_room: room.id }),
    questionsAsked(db, room.payer_id),
    pinsOf(db, room.id),
  ]);
  const members = (memberRows ?? []) as { user_id: string; role: Role; joined_at: string }[];
  const rows = (messageRows ?? []) as unknown as MessageRow[];
  const people = await peopleOf(db, [...members.map((m) => m.user_id), ...rows.flatMap((m) => m.user_id ?? []), ...pinned.flatMap((p) => p.message.user_id ?? [])]);
  const plans = (planRows ?? []) as unknown as { id: string; message_id: number; chosen: boolean; created_at: string; room_messages: { user_id: string | null; meta: Record<string, unknown>; status: string } | null }[];

  return yes({
    room: {
      id: room.id,
      name: room.name,
      lifespan: room.lifespan,
      event_date: room.event_date,
      archived: Boolean(room.archived_at),
      paid: Boolean(paid),
      link: room.code ? roomLink(room.code) : null,
      size: room.max_members,
    },
    me: { id: me, role: seat.role, muted: seat.muted, read: seat.lastRead, pays: room.payer_id === me },
    questions: { asked: Math.min(asked, ROOM_QUESTIONS), allowance: ROOM_QUESTIONS },
    people: members.map((m) => ({ ...(people.get(m.user_id) ?? { id: m.user_id, name: "Someone", photo: null }), role: m.role })),
    // Whoever wrote something here and has since left, so their words keep a name.
    left: [...people.values()].filter((p) => !members.some((m) => m.user_id === p.id)),
    blocked: [...hidden],
    pins: pinned.filter((p) => !p.message.user_id || !hidden.has(p.message.user_id)),
    ...(brief
      ? {}
      : {
          messages: rows
            .slice(0, PAGE)
            .filter((m) => !m.user_id || !hidden.has(m.user_id))
            .reverse(),
          more: rows.length > PAGE,
          from: rows.slice(0, PAGE).pop()?.id ?? null,
        }),
    plans: plans
      .filter((p) => p.room_messages?.status === "visible" && p.room_messages.meta.plan && !(p.room_messages.user_id && hidden.has(p.room_messages.user_id)))
      .map((p) => ({ message_id: p.message_id, user_id: p.room_messages!.user_id, chosen: p.chosen, plan: p.room_messages!.meta.plan, votes: p.room_messages!.meta.votes ?? [[], [], []] })),
  });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rename"), name: z.string().trim().min(1).max(50) }),
  z.object({ action: z.literal("when"), event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }),
  z.object({ action: z.literal("keep") }),
  z.object({ action: z.literal("new_link") }),
  z.object({ action: z.literal("archive") }),
  z.object({ action: z.literal("unarchive") }),
  z.object({ action: z.literal("read"), up_to: z.number().int().nonnegative() }),
  z.object({ action: z.literal("mute"), on: z.boolean() }),
  z.object({ action: z.literal("leave") }),
  z.object({ action: z.literal("pay") }),
]);

const FOR_WHOEVER_RUNS_IT = new Set(["rename", "when", "keep", "new_link", "archive", "unarchive"]);

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, "Something in that isn't right.");
  const b = parsed.data;
  const db = createFreshServiceClient();
  const seat = await seatIn(db, params.id, me);
  if (!seat) return notInRoom();
  const { room } = seat;

  // Read as each message arrives, so it is let through before anything is counted.
  if (b.action === "read") {
    await db.from("room_members").update({ last_read_id: b.up_to }).eq("room_id", room.id).eq("user_id", me).lt("last_read_id", b.up_to);
    return yes();
  }
  if (!(await allow(rateKey("rooms:change", me), 3600, 60))) return no(429, "That's a lot of changes in a short time. Try again later.");
  if (FOR_WHOEVER_RUNS_IT.has(b.action) && !runsIt(seat.role)) return no(403, "Only whoever runs the group can change that.");

  const mine = async () => (await peopleOf(db, [me])).get(me)?.name ?? "Someone";
  const failed = () => no(500, "That didn't save. Try again.");

  switch (b.action) {
    case "mute": {
      const { error } = await db.from("room_members").update({ muted: b.on }).eq("room_id", room.id).eq("user_id", me);
      return error ? failed() : yes({ muted: b.on });
    }
    case "rename": {
      if (stoppedFor(b.name)) return no(400, "That name has words we don't allow. Try another.");
      if (b.name === room.name) return yes();
      const { error } = await db.from("rooms").update({ name: b.name }).eq("id", room.id);
      if (error) return failed();
      await note(db, room.id, `${await mine()} named the group ${b.name}`, "renamed", [me]);
      return yes();
    }
    case "when": {
      if (room.lifespan !== "temporary") return no(400, "Only a group for one outing has a day.");
      if (b.event_date && b.event_date < new Date().toISOString().slice(0, 10)) return no(400, "That day has already passed.");
      const { error } = await db.from("rooms").update({ event_date: b.event_date }).eq("id", room.id);
      if (error) return failed();
      await note(db, room.id, b.event_date ? `${await mine()} set the day: ${shortDate(b.event_date)}` : `${await mine()} took the day off this group`, "when", [me]);
      return yes();
    }
    case "keep": {
      const { error } = await db.from("rooms").update({ lifespan: "permanent", event_date: null }).eq("id", room.id);
      if (error) return failed();
      await note(db, room.id, `${await mine()} kept this group for good`, "kept", [me]);
      return yes();
    }
    case "new_link": {
      const code = newRoomCode();
      const { error } = await db.from("rooms").update({ code }).eq("id", room.id);
      return error ? failed() : yes({ link: roomLink(code) });
    }
    case "archive": {
      if (room.archived_at) return yes();
      const { error } = await db.from("rooms").update({ archived_at: new Date().toISOString() }).eq("id", room.id);
      if (error) return failed();
      await note(db, room.id, `${await mine()} archived the group. It can still be read.`, "archived", [me]);
      return yes();
    }
    case "unarchive": {
      const { data: back, error } = await db.rpc("room_unarchive", { p_room: room.id, p_limit: ROOMS_PER_PLAN });
      if (error) return failed();
      if (!back) return no(409, `The group plan here already covers ${ROOMS_PER_PLAN} groups. Archive another one first.`, "plan_full");
      await note(db, room.id, `${await mine()} brought the group back`, "back", [me]);
      return yes();
    }
    case "leave": {
      const called = await mine();
      const { error } = await db.rpc("room_leave", { p_room: room.id, p_user: me });
      if (error) return failed();
      // The last one out takes the group with them, and then there is nobody to tell.
      const { data: left } = await db.from("rooms").select("payer_id, room_members(user_id, role)").eq("id", room.id).maybeSingle();
      if (left) {
        await note(db, room.id, `${called} left ${calledRoom(room)}`, "left", [me]);
        if (seat.role === "owner") {
          const owner = (left as unknown as { room_members: { user_id: string; role: Role }[] }).room_members.find((m) => m.role === "owner");
          if (owner) await note(db, room.id, `${(await peopleOf(db, [owner.user_id])).get(owner.user_id)?.name ?? "Someone"} runs the group now`, "owner", [owner.user_id]);
        }
        if (room.payer_id === me) await note(db, room.id, PLAN_STOPPED, "unpaid");
      }
      return yes();
    }
    case "pay": {
      const { data: paid } = await db.rpc("room_is_paid", { p_room: room.id });
      if (paid && room.payer_id !== me) return no(409, "Somebody in the group is already paying for it.", "paid");
      const { data: took, error } = await db.rpc("room_take_over", { p_room: room.id, p_user: me, p_limit: ROOMS_PER_PLAN });
      if (error) return failed();
      const plan = await groupPlanOf(db, me);
      if (!plan.active) return no(402, "This needs the group plan. One person pays, and everybody else is free.", "group_plan");
      if (!took) return no(409, `Your group plan already covers ${ROOMS_PER_PLAN} groups. Archive one to take this over.`, "plan_full");
      if (!paid) await note(db, room.id, "The group plan is running again, so everybody can write.", "paid");
      return yes();
    }
  }
}
