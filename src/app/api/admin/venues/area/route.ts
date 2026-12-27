import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";

/*
 * Where a venue is: the area it is filed under, and its upcoming events with
 * it (events carry the area too), or its pin. For Areas and Map pins.
 */
export const dynamic = "force-dynamic";

const Body = z.union([
  z.object({ venueId: z.string().uuid(), areaId: z.string().uuid() }),
  // Inside Ghana, or the two numbers are the wrong way round.
  z.object({ venueId: z.string().uuid(), lat: z.number().min(4).max(12), lng: z.number().min(-4).max(2) }),
]);

export async function POST(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Which place, and where?" }, { status: 400 });
  const db = gate.supabase;
  const b = parsed.data;
  const { data, error } = await db
    .from("venues")
    .update("areaId" in b ? { area_id: b.areaId } : { lat: b.lat, lng: b.lng })
    .eq("id", b.venueId)
    .select("id");
  if (error || !data?.length) return NextResponse.json({ error: "That didn't save. Reload the page and try again." }, { status: error ? 500 : 404 });
  if ("areaId" in b) {
    const events = await db.from("events").update({ area_id: b.areaId }).eq("venue_id", b.venueId).gte("event_date", new Date().toISOString().slice(0, 10));
    if (events.error) return NextResponse.json({ error: "The place moved, but its events didn't. Move it again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
