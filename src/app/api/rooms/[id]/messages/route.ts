import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { background } from "@/lib/background";
import { cardForEvent, cardForFilm, cardForVenue } from "@/lib/chat/cards";
import { ASKS_DURO, answerInRoom } from "@/lib/roomDuro";
import {
  MESSAGE_COLUMNS,
  MESSAGE_MAX,
  PAGE,
  ROOM_QUESTIONS,
  accountOf,
  blockedBy,
  closed,
  firstName,
  no,
  notInRoom,
  note,
  peopleOf,
  runsIt,
  seatIn,
  signInFirst,
  tellRoom,
  yes,
  type MessageRow,
} from "@/lib/rooms";
import { stoppedFor } from "@/lib/screenWords";

/*
 * What a group says (0123).
 *
 * GET     ?before=<id>  an older page, or with &far=1 a bigger one, on the way back to
 *                       something pinned;  ?after=<id>  what a phone missed while it was away
 * POST    { client_id, body, reply_to?, venue_id? | event_id? | film_slug? }. "@Duro" in it asks Duro
 * DELETE  ?message=<id>  take it back: your own, or anybody's if you run the group
 *
 * The message goes back the moment it is saved; the other phones hear of it
 * live, their owners by push, and Duro answers, all after that.
 */
export const dynamic = "force-dynamic";
// Duro's answer is written after the reply, within this.
export const maxDuration = 120;

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const q = new URL(req.url).searchParams;
  const before = Number(q.get("before") ?? 0);
  const after = Number(q.get("after") ?? 0);
  if (!Number.isSafeInteger(before) || !Number.isSafeInteger(after) || before < 0 || after < 0) return no(400, "Which messages?");
  const size = q.get("far") === "1" ? 200 : PAGE;
  const db = createFreshServiceClient();
  const [seat, hidden] = await Promise.all([seatIn(db, params.id, me), blockedBy(db, me)]);
  if (!seat) return notInRoom();

  let query = db.from("room_messages").select(MESSAGE_COLUMNS).eq("room_id", seat.room.id);
  if (after) query = query.gt("id", after).order("id", { ascending: true }).limit(200);
  else query = (before ? query.lt("id", before) : query).order("id", { ascending: false }).limit(size + 1);
  const { data, error } = await query;
  if (error) return no(500, "Those messages didn't load. Try again.");
  const rows = (data ?? []) as unknown as MessageRow[];
  const more = after ? rows.length === 200 : rows.length > size;
  const page = after ? rows : rows.slice(0, size).reverse();
  const shown = page.filter((m) => !m.user_id || !hidden.has(m.user_id));
  const people = await peopleOf(db, shown.flatMap((m) => m.user_id ?? []));
  // `from`: where this page starts, so one made wholly of somebody blocked can still be scrolled past.
  return yes({ messages: shown, more, from: page[0]?.id ?? null, people: [...people.values()] });
}

const Body = z
  .object({
    /** Made on the phone: the same message sent twice over a bad line lands once. */
    client_id: z.string().uuid(),
    body: z.string().trim().max(MESSAGE_MAX).default(""),
    reply_to: z.number().int().positive().nullable().optional(),
    venue_id: z.string().uuid().optional(),
    event_id: z.string().uuid().optional(),
    film_slug: z
      .string()
      .regex(/^[\w-]{1,160}$/)
      .optional(),
  })
  .refine((b) => b.body || b.venue_id || b.event_id || b.film_slug);

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, `A message can be up to ${MESSAGE_MAX.toLocaleString("en-GB")} letters.`);
  const b = parsed.data;
  const db = createFreshServiceClient();
  const [seat, withinReason] = await Promise.all([seatIn(db, params.id, me), allow(rateKey("rooms:send", me), 60, 40)]);
  if (!seat) return notInRoom();
  if (!withinReason) return no(429, "That's a lot of messages in a minute. Take a breath and try again.");
  const { room } = seat;
  const shut = await closed(db, room);
  if (shut) return shut;
  const stopped = stoppedFor(b.body);
  if (stopped) return no(400, `That wasn't sent. It reads as ${stopped}, which isn't allowed here.`, "words");

  // Built here from the catalogue, so a card can never say what the catalogue does not.
  const card = b.venue_id ? await cardForVenue(db, b.venue_id) : b.event_id ? await cardForEvent(db, b.event_id) : b.film_slug ? await cardForFilm(db, b.film_slug) : null;
  if (!card && b.venue_id) return no(404, "That place isn't in Duro! any more.");
  if (!card && b.event_id) return no(404, "That event isn't on any more.");
  if (!card && b.film_slug) return no(404, "That film isn't showing any more.");

  let replyTo: number | null = null;
  if (b.reply_to) {
    const { data: original } = await db.from("room_messages").select("id").eq("id", b.reply_to).eq("room_id", room.id).maybeSingle();
    replyTo = (original as { id: number } | null)?.id ?? null;
  }

  const { data: saved, error } = await db
    .from("room_messages")
    .insert({ room_id: room.id, user_id: me, kind: "text", body: b.body, reply_to: replyTo, client_id: b.client_id, meta: card ? { cards: [card] } : {} })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) {
    if (error.code !== "23505") {
      console.error("could not save a group message", error.message);
      return no(500, "That didn't send. Try again.");
    }
    // Sent already, on a line that dropped before the answer came back.
    const { data: twin } = await db.from("room_messages").select(MESSAGE_COLUMNS).eq("room_id", room.id).eq("client_id", b.client_id).eq("user_id", me).maybeSingle();
    return twin ? yes({ message: twin }) : no(409, "That didn't send. Try again.");
  }
  const message = saved as unknown as MessageRow;

  let pending: MessageRow | null = null;
  if (ASKS_DURO.test(b.body)) pending = await startAnswer(db, room.id, me);

  await background(async () => {
    const who = firstName((await peopleOf(db, [me])).get(me)?.name ?? "");
    await Promise.all([
      tellRoom(db, room, me, b.body ? `${who}: ${b.body}` : `${who} shared ${card!.title}`),
      pending ? answerInRoom(db, room, message, pending.id) : Promise.resolve(),
    ]);
  });
  return yes({ message, pending });
}

/** "Duro is answering", standing where the answer will be. Null, with a note in the group, when it cannot. */
async function startAnswer(db: ReturnType<typeof createFreshServiceClient>, roomId: string, me: string): Promise<MessageRow | null> {
  // One person cannot spend a whole group's month in an evening.
  if (!(await allow(rateKey("rooms:ask", me), 3600, 30))) {
    await note(db, roomId, "Duro is taking a short break from questions here. Try again in a little while.", "spent");
    return null;
  }
  const { data, error } = await db.rpc("consume_room_question", { p_room: roomId, p_monthly: ROOM_QUESTIONS });
  const spend = (Array.isArray(data) ? data[0] : data) as { reason: string } | undefined;
  if (error || !spend) {
    console.error("could not count a group's question", error?.message);
    await note(db, roomId, "Duro couldn't answer that one. That's on our side; ask again in a moment.", "spent");
    return null;
  }
  if (spend.reason !== "ok") {
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
    await note(db, roomId, `Duro has answered all ${ROOM_QUESTIONS} questions this group plan has for the month. More from ${next}.`, "spent");
    return null;
  }
  const { data: row, error: unsaved } = await db.from("room_messages").insert({ room_id: roomId, kind: "duro", status: "pending" }).select(MESSAGE_COLUMNS).single();
  if (unsaved) {
    console.error("could not start an answer in a group", unsaved.message);
    await db.rpc("refund_room_question", { p_room: roomId });
    return null;
  }
  return row as unknown as MessageRow;
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const id = Number(new URL(req.url).searchParams.get("message") ?? 0);
  if (!Number.isSafeInteger(id) || id <= 0) return no(400, "Which message?");
  const db = createFreshServiceClient();
  const seat = await seatIn(db, params.id, me);
  if (!seat) return notInRoom();
  const { data } = await db.from("room_messages").select("id, user_id, kind").eq("id", id).eq("room_id", seat.room.id).maybeSingle();
  const message = data as { id: number; user_id: string | null; kind: string } | null;
  if (!message || message.kind === "system") return no(404, "That message is gone.");
  if (message.user_id !== me && !runsIt(seat.role)) return no(403, "Only whoever wrote it, or runs the group, can take it away.");
  const { error } = await db.rpc("room_remove_message", { p_message: id });
  return error ? no(500, "That didn't work. Try again.") : yes();
}
