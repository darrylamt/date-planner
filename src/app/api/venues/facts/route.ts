import { NextResponse } from "next/server";
import { placeFacts } from "@/lib/listCache";

/*
 * What each place costs a head, and what it serves, for the app's Venues list:
 * its price and menu filters, and its search (27 Dec 2026). Read as the
 * public, so it can only name places the list already shows.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json(await placeFacts(), { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch (e) {
    console.error("what the list says of each place could not be worked out", e);
    return NextResponse.json({ error: "Could not list prices." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
