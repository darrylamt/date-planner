import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { createCatalogClient } from "@/lib/supabase/server";
import { listFacts } from "@/lib/listFacts";

/*
 * What each place costs a head, and what it serves, for the app's Venues list:
 * its price and menu filters, and its search (27 Dec 2026). Read as the
 * public, so it can only name places the list already shows.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * Twelve hours, across every server: it reads the whole menu table, about two
 * megabytes, and the database's free plan is counted in what leaves it (owner,
 * 9 Nov 2026). A menu added this morning is on the list by tonight.
 */
const facts = unstable_cache(() => listFacts(createCatalogClient()), ["venue-list-facts-1"], { revalidate: 12 * 3600 });

export async function GET() {
  try {
    return NextResponse.json(await facts(), { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch (e) {
    console.error("what the list says of each place could not be worked out", e);
    return NextResponse.json({ error: "Could not list prices." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
