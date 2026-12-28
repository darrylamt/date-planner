import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/adminAuth";
import { newRoomCode, note, peopleOf } from "@/lib/rooms";

/*
 * Admin -> Group reports (0123). Admins only.
 *
 * show    it is fine: back in the group if it was hidden
 * remove  taken down for everybody
 * eject   taken down, and whoever wrote it is put out of that group, whose
 *         link is remade so it does not let them back in
 *
 * Whatever is decided, the copy of the words kept for deciding is let go.
 */
export const dynamic = "force-dynamic";

const Body = z.object({ id: z.number().int().positive(), action: z.enum(["show", "remove", "eject"]) });

export async function POST(req: Request) {
  const gate = await requireStaff([]);
  if (!gate.ok) return gate.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Which message?" }, { status: 400 });
  const { id, action } = parsed.data;
  const db = gate.supabase;
  const { data } = await db.from("room_messages").select("id, room_id, user_id, status, held_body").eq("id", id).maybeSingle();
  const message = data as { id: number; room_id: string; user_id: string | null; status: string; held_body: string | null } | null;
  if (!message) return NextResponse.json({ error: "That message is gone." }, { status: 404 });

  if (action === "show") {
    const back = message.status === "held" ? { status: "visible", ...(message.held_body !== null ? { body: message.held_body } : {}) } : {};
    const { error } = await db.from("room_messages").update({ ...back, held_body: null, reports: 0 }).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await db.rpc("room_remove_message", { p_message: id });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { error: kept } = await db.from("room_messages").update({ held_body: null }).eq("id", id);
    if (kept) return NextResponse.json({ error: "The message is down, but the copy kept for the team isn't gone. Press it again." }, { status: 500 });
    if (action === "eject" && message.user_id) {
      const { data: seat } = await db.from("room_members").select("role").eq("room_id", message.room_id).eq("user_id", message.user_id).maybeSingle();
      if (seat) {
        const name = (await peopleOf(db, [message.user_id])).get(message.user_id)?.name ?? "Someone";
        // The new link before they go: once they are out, pressing this again would not come here.
        const { error: oldLink } = await db.from("rooms").update({ code: newRoomCode() }).eq("id", message.room_id);
        const { error: stayed } = oldLink ? { error: oldLink } : await db.rpc("room_leave", { p_room: message.room_id, p_user: message.user_id });
        if (stayed) return NextResponse.json({ error: "The message is down, but they are still in the group. Try that again." }, { status: 500 });
        await note(db, message.room_id, `The Duro! team removed ${name} from the group`, "removed", [message.user_id]);
      }
    }
  }
  const { error: left } = await db.from("room_reports").update({ resolved: true }).eq("message_id", id);
  if (left) return NextResponse.json({ error: "Done, but it's still on this list. Press it again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
