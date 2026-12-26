import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { background } from "@/lib/background";
import { MESSAGE_COLUMNS, accountOf, closed, firstName, no, notInRoom, peopleOf, runsIt, seatIn, signInFirst, tellRoom, yes, type MessageRow } from "@/lib/rooms";
import { stoppedFor } from "@/lib/screenWords";

/*
 * A group's polls (0123): "Osu or Labone?"
 *
 * POST { action: "create", client_id, question, options, multiple? }
 *      { action: "vote", message_id, options }   an empty list takes it back
 *      { action: "close", message_id }           whoever asked, or runs the group
 *
 * A poll is a message, and who chose what is written into it (room_tally), so
 * a vote reaches every phone the way a message does. Everybody sees who voted
 * for what, and the app says so beside the choices.
 */
export const dynamic = "force-dynamic";

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    client_id: z.string().uuid(),
    question: z.string().trim().min(1).max(200),
    options: z.array(z.string().trim().min(1).max(80)).min(2).max(8),
    multiple: z.boolean().default(false),
  }),
  z.object({ action: z.literal("vote"), message_id: z.number().int().positive(), options: z.array(z.number().int().min(0).max(7)).max(8) }),
  z.object({ action: z.literal("close"), message_id: z.number().int().positive() }),
]);

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, "A poll needs a question and two to eight choices.");
  const b = parsed.data;
  const db = createFreshServiceClient();
  const seat = await seatIn(db, params.id, me);
  if (!seat) return notInRoom();
  const { room } = seat;
  if (!(await allow(rateKey("rooms:send", me), 60, 40))) return no(429, "That's a lot in a minute. Take a breath and try again.");
  const shut = await closed(db, room);
  if (shut) return shut;

  if (b.action === "create") {
    if (new Set(b.options.map((o) => o.toLowerCase())).size !== b.options.length) return no(400, "Two of those choices are the same.");
    const stopped = stoppedFor([b.question, ...b.options].join("\n"));
    if (stopped) return no(400, `That wasn't sent. It reads as ${stopped}, which isn't allowed here.`, "words");
    const { data, error } = await db
      .from("room_messages")
      .insert({
        room_id: room.id,
        user_id: me,
        kind: "poll",
        client_id: b.client_id,
        meta: { question: b.question, options: b.options, multiple: b.multiple, closed: false, votes: b.options.map(() => []) },
      })
      .select(MESSAGE_COLUMNS)
      .single();
    if (error) {
      const { data: twin } = error.code === "23505" ? await db.from("room_messages").select(MESSAGE_COLUMNS).eq("room_id", room.id).eq("client_id", b.client_id).eq("user_id", me).maybeSingle() : { data: null };
      if (twin) return yes({ message: twin });
      console.error("could not save a poll", error.message);
      return no(500, "That didn't send. Try again.");
    }
    await background(async () => {
      const who = firstName((await peopleOf(db, [me])).get(me)?.name ?? "");
      await tellRoom(db, room, me, `${who} asked: ${b.question}`);
    });
    return yes({ message: data });
  }

  const read = async () => (await db.from("room_messages").select(MESSAGE_COLUMNS).eq("id", b.message_id).eq("room_id", room.id).eq("kind", "poll").eq("status", "visible").maybeSingle()).data as unknown as MessageRow | null;
  const poll = await read();
  if (!poll) return no(404, "That poll is gone.");

  if (b.action === "vote") {
    const { data: counted, error } = await db.rpc("room_vote", { p_message: poll.id, p_user: me, p_options: b.options });
    if (error) return no(500, "That didn't save. Try again.");
    if (!counted) return no(409, poll.meta.multiple || b.options.length < 2 ? "That poll is closed." : "That poll takes one choice each.", "closed");
    return yes({ message: await read() });
  }

  if (poll.user_id !== me && !runsIt(seat.role)) return no(403, "Only whoever asked, or runs the group, can close it.");
  // Written over a reading a vote may have changed since, then counted again from the votes themselves, so none is lost.
  const { error } = await db.from("room_messages").update({ meta: { ...poll.meta, closed: true } }).eq("id", poll.id).eq("status", "visible");
  if (error) return no(500, "That didn't save. Try again.");
  await db.rpc("room_tally", { p_message: poll.id });
  return yes({ message: await read() });
}
