import { NextResponse } from "next/server";
import { z } from "zod";
import { createFreshServiceClient, getCaller } from "@/lib/supabase/server";
import { allow, rateKey } from "@/lib/rateLimit";

/*
 * Pinning in somebody's own chat with Durobot (owner, 31 Dec 2026).
 *
 * POST  { message, on }  pin one message of theirs, or take the pin off
 *
 * The pin is kept in the message, as a block of type "cards" with nothing in
 * it but when it was pinned. The model is never sent that type (loadHistory),
 * and it goes wherever the conversation does, a new phone included.
 */
export const dynamic = "force-dynamic";

const Body = z.object({ message: z.string().uuid(), on: z.boolean() });
type Block = { type?: string; pinned?: string };

export async function POST(req: Request) {
  const no = (status: number, message: string) => NextResponse.json({ ok: false, message }, { status });
  const caller = await getCaller(req).catch(() => null);
  if (!caller) return no(401, "Sign in to pin messages.");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return no(400, "Which message?");
  if (!(await allow(rateKey("chat:pin", caller.id), 3600, 60))) return no(429, "That's a lot of changes in a short time. Try again later.");

  const { message, on } = parsed.data;
  const db = createFreshServiceClient();
  const { data, error } = await db.from("messages").select("content, conversations(user_id)").eq("id", message).maybeSingle();
  if (error) return no(500, "That didn't save. Try again.");
  const row = data as unknown as { content: Block[]; conversations: { user_id: string } | null } | null;
  // The id comes from the phone, so whose message it is is looked up here.
  if (!row || row.conversations?.user_id !== caller.id || !Array.isArray(row.content)) return no(404, "That message is gone.");
  const { content } = row;

  const pinned = on ? new Date().toISOString() : null;
  const kept = content.filter((b) => !b.pinned);
  const { error: unsaved } = await db
    .from("messages")
    .update({ content: pinned ? [...kept, { type: "cards", cards: [], pinned }] : kept })
    .eq("id", message);
  return unsaved ? no(500, "That didn't save. Try again.") : NextResponse.json({ ok: true, pinned });
}
