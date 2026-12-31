import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { PINS, accountOf, blockedBy, closed, no, note, notInRoom, peopleOf, pinsOf, seatIn, signInFirst, yes } from "@/lib/rooms";

/*
 * What a group keeps at the top of its chat (owner, 31 Dec 2026).
 *
 * POST  { message_id, on }  pin a message, or take the pin off. Anybody who
 *       can write in the group may do either, whoever wrote the message
 *
 * The answer is what is pinned now. How a pin is kept: pinsOf (lib/rooms.ts).
 */
export const dynamic = "force-dynamic";

const Body = z.object({ message_id: z.number().int().positive(), on: z.boolean() });

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const me = await accountOf(req);
  if (!me) return signInFirst();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, "Which message?");
  const { message_id, on } = parsed.data;
  const db = createFreshServiceClient();
  const [seat, withinReason] = await Promise.all([seatIn(db, params.id, me), allow(rateKey("rooms:pin", me), 3600, 60)]);
  if (!seat) return notInRoom();
  if (!withinReason) return no(429, "That's a lot of changes in a short time. Try again later.");
  const { room } = seat;
  const shut = await closed(db, room);
  if (shut) return shut;

  /** Off these messages, however many notes say they are pinned. */
  const unpin = (messages: number[]) =>
    db.from("room_messages").delete().eq("room_id", room.id).eq("kind", "system").eq("meta->>event", "pinned").in("meta->>message", messages.map(String));

  if (!on) {
    const { error } = await unpin([message_id]);
    if (error) return no(500, "That didn't save. Try again.");
  } else {
    const [{ data }, before] = await Promise.all([
      db.from("room_messages").select("id, kind").eq("id", message_id).eq("room_id", room.id).eq("status", "visible").neq("kind", "system").maybeSingle(),
      pinsOf(db, room.id),
    ]);
    const message = data as { id: number; kind: string } | null;
    if (!message) return no(404, "That message is gone.");
    if (!before.some((p) => p.message.id === message.id)) {
      const name = (await peopleOf(db, [me])).get(me)?.name ?? "Someone";
      const what = message.kind === "poll" ? "a poll" : message.kind === "plan" ? "a plan" : "a message";
      if (!(await note(db, room.id, `${name} pinned ${what}`, "pinned", [me], message.id))) return no(500, "That didn't save. Try again.");
      const full = before.slice(PINS - 1);
      if (full.length) await unpin(full.map((p) => p.message.id));
    }
  }

  const [now, hidden] = await Promise.all([pinsOf(db, room.id), blockedBy(db, me)]);
  return yes({ pins: now.filter((p) => !p.message.user_id || !hidden.has(p.message.user_id)) });
}
