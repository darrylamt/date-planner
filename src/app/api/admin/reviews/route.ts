import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/adminAuth";

/* Admin -> Reviews (0120): put a held or reported review up, or take it down. Admins only. */
export const dynamic = "force-dynamic";

const Body = z.object({ id: z.string().uuid(), action: z.enum(["show", "remove"]) });

export async function POST(req: Request) {
  const gate = await requireStaff([]);
  if (!gate.ok) return gate.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Which review?" }, { status: 400 });
  const db = gate.supabase;
  const { id, action } = parsed.data;
  const { error } = await db
    .from("venue_reviews")
    .update(action === "show" ? { status: "visible", held_reason: null, reports: 0 } : { status: "removed" })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Either way the reports on it have been dealt with.
  const { error: left } = await db.from("review_reports").update({ resolved: true }).eq("review_id", id);
  if (left) return NextResponse.json({ error: "Done, but it's still on this list. Press it again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
