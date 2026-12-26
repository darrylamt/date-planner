import { z } from "zod";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";
import { alertOwner } from "@/lib/outage";
import { background } from "@/lib/background";
import { REPORTS_TO_HIDE, accountOf, newRoomCode, no, notInRoom, note, peopleOf, roomLink, runsIt, seatIn, signInFirst, yes, type Role } from "@/lib/rooms";

/*
 * The people in a group (0123).
 *
 * POST { action, user_id }  remove            whoever runs it; the link is remade, so it does not let them back in
 *                           admin | member    its owner alone
 *                           owner             its owner, handing it over
 *                           block | unblock   anybody: that person's messages stop reaching you, here and in every group
 *      { action: "report", message_id, reason? }
 *
 * Blocking is one table for the whole app (user_blocks, 0120), so somebody
 * blocked over a review is blocked here too.
 */
export const dynamic = "force-dynamic";

const who = z.string().uuid();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("remove"), user_id: who }),
  z.object({ action: z.literal("admin"), user_id: who }),
  z.object({ action: z.literal("member"), user_id: who }),
  z.object({ action: z.literal("owner"), user_id: who }),
  z.object({ action: z.literal("block"), user_id: who }),
  z.object({ action: z.literal("unblock"), user_id: who }),
  z.object({ action: z.literal("report"), message_id: z.number().int().positive(), reason: z.string().trim().max(300).optional() }),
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
  if (!(await allow(rateKey("rooms:change", me), 3600, 60))) return no(429, "That's a lot of changes in a short time. Try again later.");
  const failed = () => no(500, "That didn't save. Try again.");

  if (b.action === "report") {
    const { data } = await db.from("room_messages").select("user_id, kind, status").eq("id", b.message_id).eq("room_id", room.id).maybeSingle();
    const message = data as { user_id: string | null; kind: string; status: string } | null;
    if (!message || message.kind === "system" || message.status === "removed") return no(404, "That message is gone.");
    if (message.user_id === me) return no(400, "That's your own message. You can take it back instead.");
    const { data: hid, error } = await db.rpc("room_report", { p_message: b.message_id, p_user: me, p_reason: b.reason || null, p_hold: REPORTS_TO_HIDE });
    if (error) return failed();
    await background(() =>
      alertOwner({ key: "group-report", area: "other", title: "A group message was reported", body: "Look at it in Admin, Group reports. Apple expects an answer within a day." }),
    );
    return yes({ hidden: Boolean(hid), message: "Thanks. The Duro! team will look at it within a day. You can also block whoever wrote it." });
  }

  if (b.user_id === me) return no(400, "That's you.");
  const { data: seatRow } = await db.from("room_members").select("role").eq("room_id", room.id).eq("user_id", b.user_id).maybeSingle();
  const role = (seatRow as { role: Role } | null)?.role ?? null;
  const names = await peopleOf(db, [me, b.user_id]);
  const mine = names.get(me)?.name ?? "Someone";
  const theirs = names.get(b.user_id)?.name ?? "Someone";

  if (b.action === "block" || b.action === "unblock") {
    if (b.action === "unblock") {
      const { error } = await db.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", b.user_id);
      return error ? failed() : yes();
    }
    // Somebody met here, now or before they left: this is not a way to try other people's ids.
    if (!role) {
      const { data: wrote } = await db.from("room_messages").select("id").eq("room_id", room.id).eq("user_id", b.user_id).limit(1);
      if (!wrote?.length) return no(404, "They aren't in this group.");
    }
    const { error } = await db.from("user_blocks").upsert({ blocker_id: me, blocked_id: b.user_id }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
    return error ? failed() : yes();
  }

  if (!role) return no(404, "They aren't in this group any more.");

  if (b.action === "remove") {
    if (!runsIt(seat.role)) return no(403, "Only whoever runs the group can remove people.");
    if (role === "owner" || (role === "admin" && seat.role !== "owner")) return no(403, "Only the group's owner can do that.");
    const { error } = await db.rpc("room_leave", { p_room: room.id, p_user: b.user_id });
    if (error) return failed();
    // The link they were given would let them straight back in.
    const code = newRoomCode();
    await db.from("rooms").update({ code }).eq("id", room.id);
    await note(db, room.id, `${mine} removed ${theirs}`, "removed", [me, b.user_id]);
    return yes({ link: roomLink(code) });
  }

  if (seat.role !== "owner") return no(403, "Only the group's owner can do that.");
  const { error } = await db.from("room_members").update({ role: b.action }).eq("room_id", room.id).eq("user_id", b.user_id);
  if (error) return failed();
  if (b.action === "owner") {
    // Theirs first, then mine: stopping halfway leaves two owners rather than none.
    await db.from("room_members").update({ role: "admin" }).eq("room_id", room.id).eq("user_id", me);
    await note(db, room.id, `${theirs} runs the group now`, "owner", [b.user_id]);
  } else {
    await note(db, room.id, b.action === "admin" ? `${theirs} can now help run the group` : `${theirs} no longer helps run the group`, "roles", [b.user_id]);
  }
  return yes();
}
