import type { VenueListing } from "./data";
import { haversineKm } from "./transport";

/**
 * What comes first on the Venues list (27 Dec 2026).
 *
 * It was A to Z. Three in four of the places people opened by browsing were in the first forty of the list in front of
 * them, so what they went to was mostly decided by the letter it began with.
 */
export type Order = "best" | "near" | "az";
export type Spot = { lat: number; lng: number };

/** The middle rating, and how many of them it counts for: a 5.0 from three people is not better than a 4.8 from eight hundred. */
const MIDDLE = 4.35;
const WEIGHT = 60;

/**
 * How well rated a place is. A photo is worth a third of a star, no more: enough that the list is worth looking at, not
 * so much that a far better place with none is buried. One nobody has rated yet sits a little under the middle.
 */
function score(v: VenueListing): number {
  const n = v.place_rating == null ? 0 : (v.place_rating_count ?? 0);
  return ((v.place_rating ?? MIDDLE) * n + MIDDLE * WEIGHT) / (n + WEIGHT) - (n ? 0 : 0.15) + (v.image_url ? 0.3 : 0);
}

/** "Snowman - Osu" and "Snowman (Airport)" are both Snowman. */
const brand = (name: string) => name.split(/\s+[-–(]/)[0].trim().toLowerCase();

/** Best first, and the branches of one chain spread out rather than four in a row. */
export function bestFirst(venues: VenueListing[]): VenueListing[] {
  const seen = new Map<string, number>();
  return venues
    .map((v) => ({ v, s: score(v) }))
    .sort((a, b) => b.s - a.s)
    .map(({ v, s }) => {
      const before = seen.get(brand(v.name)) ?? 0;
      seen.set(brand(v.name), before + 1);
      return { v, s: s - before * 0.15 };
    })
    .sort((a, b) => b.s - a.s)
    .map(({ v }) => v);
}

export const kmTo = (v: VenueListing, from: Spot): number | null => (v.lat == null || v.lng == null ? null : haversineKm(from, { lat: v.lat, lng: v.lng }));

/** Nearest first. One whose place on the map we do not hold comes last. */
export const nearestFirst = (venues: VenueListing[], from: Spot): VenueListing[] =>
  venues
    .map((v) => ({ v, km: kmTo(v, from) ?? Infinity }))
    .sort((a, b) => (a.km === b.km ? 0 : a.km - b.km))
    .map(({ v }) => v);

/** "350 m", "1.2 km", "14 km", in a straight line. */
export const howFar = (km: number): string => (km < 0.95 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : km < 9.95 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("en-GB")} km`);
