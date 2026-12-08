import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/adminAuth";

/*
 * Admin -> Areas -> Check pins: move a venue to the area its pin is in, and
 * its upcoming events with it (events carry the area too).
 */
export const dynamic = "force-dynamic";

const Body = z.object({ venueId: z.string().uuid(), areaId: z.string().uuid() });

export async function POST(req: Request) {
  const gate = await requireStaff([]);
  if (!gate.ok) return gate.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Which venue and area?" }, { status: 400 });
  const db = gate.supabase;
  const { venueId, areaId } = parsed.data;
  const { error } = await db.from("venues").update({ area_id: areaId }).eq("id", venueId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await db.from("events").update({ area_id: areaId }).eq("venue_id", venueId).gte("event_date", new Date().toISOString().slice(0, 10));
  return NextResponse.json({ ok: true });
}
