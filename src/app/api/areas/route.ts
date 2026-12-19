import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { createCatalogClient, createServiceClient } from "@/lib/supabase/server";
import { liveAreas } from "@/lib/coverage";
import { areaCentroids } from "@/lib/areaCentroids";
import { townsThatPlan } from "@/lib/plannableTowns";

/**
 * The areas the app may offer: those with at least one venue a plan can
 * actually use (see liveAreas), in a town where a plan can be made at all
 * (townsThatPlan). Public, and cached for a few minutes at the edge, because
 * it changes only when a venue is priced or switched off.
 */
export const revalidate = 300;
// Asking each town for a plan takes a few seconds when the answer is not cached.
export const maxDuration = 60;

/*
 * Twelve hours, across every server: a town gains a plan only when somebody
 * adds its menus, by hand, and asking all of them reads about a megabyte from
 * the database (owner, 9 Nov 2026: egress is the free plan's limit).
 */
const plannableTowns = unstable_cache((towns: string[]) => townsThatPlan(createCatalogClient(), towns), ["plannable-towns"], {
  revalidate: 12 * 3600,
});

export async function GET() {
  try {
    const db = createServiceClient();
    const [live, centres] = await Promise.all([liveAreas(db), areaCentroids(db)]);
    /*
     * Towns that cannot make a plan are left out, so nobody picks one
     * (owner, 19 Dec 2026). If asking fails, every town stays: the list is a
     * courtesy, and an empty one would leave the app with nothing to offer.
     */
    const towns = [...new Set(live.map((a) => a.city))].sort();
    const planning = new Set(await plannableTowns(towns).catch(() => towns));
    /*
     * The middle of each area, from its located venues, so the redesigned app
     * can draw them on a map (2 Nov 2026). Additive: an older app ignores it,
     * and an area with no located venue simply has none.
     */
    const at = new Map(centres.map((c) => [c.id, c]));
    const areas = live
      .filter((a) => planning.has(a.city))
      .map((a) => {
        const c = at.get(a.id);
        return c?.lat != null && c?.lng != null
          ? { ...a, lat: Math.round(c.lat * 1e4) / 1e4, lng: Math.round(c.lng * 1e4) / 1e4 }
          : a;
      });
    return NextResponse.json(
      { areas },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch (e) {
    console.error("live areas failed", e);
    return NextResponse.json({ error: "Could not list areas." }, { status: 500 });
  }
}
