import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { background } from "@/lib/background";
import { longDate } from "@/lib/format";
import {
  MESSAGE_COLUMNS,
  UUID,
  accountOf,
  closed,
  firstName,
  no,
  notInRoom,
  note,
  peopleOf,
  planForGroup,
  runsIt,
  seatIn,
  signInFirst,
  tellRoom,
  yes,
  type MessageRow,
  type PlanBrief,
} from "@/lib/rooms";
import type { Itinerary, PlanInputs } from "@/lib/types";

/*
 * A group's plans (0123).
 *
 * GET  ?plan=<id>                               one of them in full, to open or save
 * POST { action: "share", client_id, slug }     a copy of the caller's own saved plan
 *      { action: "answer", message_id, option } 0 in, 1 maybe, 2 can't, null to take it back
 *      { action: "choose", plan_id, on }        settle on one for its day, or not
 *
 * Duro's plans arrive here by themselves (roomDuro.ts); taking one away is
 * taking its message away (messages, DELETE).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const id = new URL(req.url).searchParams.get("plan") ?? "";
  if (!UUID.test(id)) return no(400, "Which plan?");
  const db = createFreshServiceClient();
  const seat = await seatIn(db, params.id, me);
  if (!seat) return notInRoom();
  const { data } = await db.from("room_plans").select("id, title, inputs, itinerary, chosen").eq("id", id).eq("room_id", seat.room.id).maybeSingle();
  return data ? yes({ plan: data }) : no(404, "That plan is gone.");
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("share"), client_id: z.string().uuid(), slug: z.string().min(1).max(60) }),
  z.object({ action: z.literal("answer"), message_id: z.number().int().positive(), option: z.number().int().min(0).max(2).nullable() }),
  z.object({ action: z.literal("choose"), plan_id: z.string().uuid(), on: z.boolean() }),
]);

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
  if (!(await allow(rateKey("rooms:send", me), 60, 40))) return no(429, "That's a lot in a minute. Take a breath and try again.");
  const shut = await closed(db, room);
  if (shut) return shut;
  const message = async (id: number) => (await db.from("room_messages").select(MESSAGE_COLUMNS).eq("id", id).eq("room_id", room.id).maybeSingle()).data as unknown as MessageRow | null;

  if (b.action === "share") {
    const { data } = await db.from("plans").select("inputs, itinerary, surprise").eq("share_slug", b.slug).eq("user_id", me).maybeSingle();
    const mine = data as { inputs: PlanInputs; itinerary: Itinerary; surprise: boolean | null } | null;
    if (!mine) return no(404, "Save the plan first, then send it.");
    // A surprise shows its stops one at a time (0112). A copy in a group would show them all.
    if (mine.surprise) return no(409, "This plan is a surprise, and a group would see every stop. Turn Surprise off first.", "surprise");
    const kept = planForGroup(mine.inputs, mine.itinerary);
    if (!kept) return no(400, "That plan can't be sent to a group.");
    const { data: saved, error } = await db
      .from("room_messages")
      .insert({ room_id: room.id, user_id: me, kind: "plan", client_id: b.client_id, meta: { plan: kept.brief, votes: [[], [], []] } })
      .select(MESSAGE_COLUMNS)
      .single();
    if (error) {
      const { data: twin } = error.code === "23505" ? await db.from("room_messages").select(MESSAGE_COLUMNS).eq("room_id", room.id).eq("client_id", b.client_id).eq("user_id", me).maybeSingle() : { data: null };
      if (twin) return yes({ message: twin });
      console.error("could not send a plan to a group", error.message);
      return no(500, "That didn't send. Try again.");
    }
    const sent = saved as unknown as MessageRow;
    const { error: unkept } = await db.from("room_plans").insert({
      id: kept.brief.id,
      room_id: room.id,
      message_id: sent.id,
      title: kept.brief.title,
      plan_date: kept.brief.date,
      inputs: kept.inputs,
      itinerary: kept.itinerary,
    });
    if (unkept) {
      // A card nobody can open is worse than none.
      console.error("could not keep a plan for a group", unkept.message);
      await db.rpc("room_remove_message", { p_message: sent.id });
      return no(500, "That didn't send. Try again.");
    }
    await background(async () => {
      const who = firstName((await peopleOf(db, [me])).get(me)?.name ?? "");
      await tellRoom(db, room, me, `${who} shared a plan: ${kept.brief.title}. Are you in?`);
    });
    return yes({ message: sent });
  }

  if (b.action === "answer") {
    const { data: counted, error } = await db.rpc("room_vote", { p_message: b.message_id, p_user: me, p_options: b.option === null ? [] : [b.option] });
    if (error) return no(500, "That didn't save. Try again.");
    const now = await message(b.message_id);
    return counted && now ? yes({ message: now }) : no(404, "That plan is gone.");
  }

  if (!runsIt(seat.role)) return no(403, "Only whoever runs the group can settle on a plan.");
  const { data: row } = await db.from("room_plans").select("message_id, chosen, room_messages(meta)").eq("id", b.plan_id).eq("room_id", room.id).maybeSingle();
  const plan = row as unknown as { message_id: number; chosen: boolean; room_messages: { meta: { plan?: PlanBrief } } | null } | null;
  if (!plan) return no(404, "That plan is gone.");
  const { error } = await db.rpc("room_choose_plan", { p_plan: b.plan_id, p_on: b.on });
  if (error) return no(500, "That didn't save. Try again.");
  const brief = plan.room_messages?.meta.plan;
  if (b.on && !plan.chosen && brief) {
    const who = (await peopleOf(db, [me])).get(me)?.name ?? "Someone";
    await note(db, room.id, `${who} settled on ${brief.title} for ${longDate(brief.date)}`, "chosen", [me]);
    await background(() => tellRoom(db, room, me, `It's settled: ${brief.title}, ${longDate(brief.date)} from ${brief.start}.`));
  }
  return yes({ message: await message(plan.message_id) });
}
