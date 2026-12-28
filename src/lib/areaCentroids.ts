import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetchAll";
import type { AreaForMatch } from "./places";

/**
 * Where each area actually is, averaged from the venues already filed under it.
 *
 * The areas table holds a name and a city and no coordinates, which was fine
 * while a human picked the area from a list. It stops being fine the moment
 * Google is asked where a place is, because Google answers in sub-metro
 * districts: Cypher Zone in Labone and Bliss at Airport come back as the same
 * "Kpeshie" though they are four kilometres apart.
 *
 * The venues themselves already carry coordinates, so the catalogue knows the
 * answer without a new column: the middle of the places we have filed under
 * "Labone" is, near enough, Labone. Derived rather than stored so it improves
 * on its own as venues are added, and so there is no second copy of the truth
 * to drift.
 */
export async function areaCentroids(supabase: SupabaseClient): Promise<AreaForMatch[]> {
  const [areas, venues] = await Promise.all([
    fetchAllRows<{ id: string; name: string; city: string | null }>((a, b) => supabase.from("areas").select("id, name, city").order("name").order("id").range(a, b)),
    // A page of rows at a time: the database hands over a thousand at most, however many are asked for.
    fetchAllRows<Pinned>((a, b) => supabase.from("venues").select("area_id, lat, lng").not("lat", "is", null).not("lng", "is", null).order("id").range(a, b)),
  ]);
  const middles = medianPins(venues);
  // An area with no located venue yet has no centre, and is skipped by the
  // distance match rather than being given a fabricated one at 0,0.
  return areas.map((a) => ({ id: a.id, name: a.name, city: a.city || "Accra", lat: middles.get(a.id)?.lat ?? null, lng: middles.get(a.id)?.lng ?? null }));
}

/** A place, as far as the middle of its area is concerned. */
export interface Pinned {
  area_id: string | null;
  lat: number | null;
  lng: number | null;
}

/**
 * The median of the area's venues, not the mean (owner, 8 Dec 2026): a few
 * venues filed under the wrong area dragged a mean kilometres away ("Beach
 * Road" held Accra and Takoradi places), and every distance check against it
 * went wrong. The middle venue stays put while most are right.
 */
export function medianPins(venues: Pinned[]): Map<string, { lat: number; lng: number }> {
  const pins = new Map<string, { lat: number[]; lng: number[] }>();
  for (const v of venues) {
    if (!v.area_id || v.lat == null || v.lng == null) continue;
    const cur = pins.get(v.area_id) ?? { lat: [], lng: [] };
    cur.lat.push(Number(v.lat));
    cur.lng.push(Number(v.lng));
    pins.set(v.area_id, cur);
  }
  return new Map([...pins].map(([id, p]) => [id, { lat: median(p.lat), lng: median(p.lng) }]));
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
