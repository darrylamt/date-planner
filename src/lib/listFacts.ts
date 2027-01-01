import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetchAll";
import { FREE_TYPES, freeToVisit } from "./budget";
import { describePrice, menuOwnerOf } from "./chat/tools/shared";
import { knownFor, onMenu } from "./dishes";
import { haversineKm } from "./transport";
import type { MenuItem, Venue } from "./types";

/**
 * What each place costs a head and what it serves, for the app's Venues list, its filters and its search (27 Dec 2026).
 *
 * The price is the same figure Durobot quotes (describePrice), so the two cannot disagree. The list used to print only an average
 * somebody had typed in, which 29 places had, while 240 have a price that can be worked out from what we hold. A place
 * with no price is left out rather than guessed at.
 */
export type ListPrice = { free: true } | { entry: number } | { about: number } | { from: number; to: number };
export interface ListFacts {
  prices: Record<string, ListPrice>;
  /** The dishes and drinks each serves, of the ones people look for (dishes.ts). */
  menu: Record<string, string>;
  /** And what a place's description says it is known for. */
  about: Record<string, string>;
  /** Priced, with too little round it to build an outing of: its page does not offer to plan around it (1 Jan 2027). */
  alone: string[];
}

/** As far as a plan goes for the rest of an outing round one place (aroundPlace.ts, ROUND_IT_KM). */
const ROUND_KM = 15;
const EATS = new Set(["restaurant", "cafe", "lounge"]);

const VENUE = "id, type, description, is_free, entry_fee_ghs, price_source, price_spread, avg_cost_per_person_ghs, menu_shared_from, lat, lng";
const DISH = "venue_id, name, category, price_ghs, covers_people";
type VenueRow = Pick<Venue, "id" | "type" | "description" | "is_free" | "price_source" | "price_spread" | "avg_cost_per_person_ghs" | "menu_shared_from" | "lat" | "lng"> & { entry_fee_ghs: number | null };

export function listPrice(v: VenueRow, menu: MenuItem[]): ListPrice | null {
  // Somewhere you pay to walk into is its entry, whatever else is sold inside.
  if (FREE_TYPES.has(v.type) && v.entry_fee_ghs != null) return Number(v.entry_fee_ghs) > 0 ? { entry: Number(v.entry_fee_ghs) } : { free: true };
  if (v.is_free) return freeToVisit(v) ? { free: true } : null;
  const p = describePrice(v as Venue, menu);
  if (p.basis === "menu") return { about: p.typical_per_person_ghs };
  if (p.basis === "estimated") return { from: p.per_person_range_ghs[0], to: p.per_person_range_ghs[1] };
  return null;
}

/** All of it, for every place the public list shows. Reads the whole menu table, so the caller caches it. */
export async function listFacts(db: SupabaseClient): Promise<ListFacts> {
  const [venues, dishes] = await Promise.all([
    fetchAllRows<VenueRow>((from, to) => db.from("venues").select(VENUE).eq("is_active", true).order("id").range(from, to) as never),
    fetchAllRows<MenuItem>((from, to) => db.from("menu_items").select(DISH).order("id").range(from, to) as never, 1000, 6),
  ]);
  const menus = new Map<string, MenuItem[]>();
  for (const m of dishes) {
    const list = menus.get(m.venue_id);
    if (list) list.push(m);
    else menus.set(m.venue_id, [m]);
  }
  const out: ListFacts = { prices: {}, menu: {}, about: {}, alone: [] };
  for (const v of venues) {
    const menu = menus.get(menuOwnerOf(v)) ?? [];
    const price = listPrice(v, menu);
    if (price) out.prices[v.id] = price;
    const served = onMenu(v.type, menu.map((m) => m.name), v.description);
    if (served) out.menu[v.id] = served;
    const about = knownFor(v.description);
    if (about) out.about[v.id] = about;
  }
  /*
   * An outing is two stops or more with a meal in it, from places we can
   * price. Kakum's canopy walk has none within an hour and Bolgatanga prices
   * its markets and nowhere to eat: 18 of 255 on 1 Jan 2027.
   */
  const priced = venues.filter((v) => out.prices[v.id] && !("from" in out.prices[v.id]) && v.lat != null && v.lng != null);
  const at = (v: VenueRow) => ({ lat: Number(v.lat), lng: Number(v.lng) });
  for (const v of priced) {
    const near = priced.filter((o) => o.id !== v.id && haversineKm(at(v), at(o)) <= ROUND_KM);
    if (near.length < 2 || ![v, ...near].some((o) => EATS.has(o.type))) out.alone.push(v.id);
  }
  return out;
}
