import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetchAll";
import { avgIsNotAPrice, freeToVisit, waitingOnPrice } from "./budget";
import { DEFAULT_RADIUS_KM } from "./planConstants";
import { haversineKm } from "./transport";

/**
 * The kinds of place an outing is made of, as somebody signing venues thinks
 * of them, with the search that finds more of each on Google (see Discover).
 * Spas are left out on purpose: a plan never needs one, so a neighbourhood
 * without one is not short of anything.
 */
export const COVERAGE_KINDS = [
  { id: "eat", label: "To eat", types: ["restaurant"], discover: "restaurants" },
  { id: "drinks", label: "Bars", types: ["lounge"], discover: "bars" },
  { id: "do", label: "To do", types: ["activity", "outdoor"], discover: "things to do" },
  { id: "sweet", label: "Cafés", types: ["cafe", "dessert"], discover: "dessert shops" },
] as const;

export type CoverageKind = (typeof COVERAGE_KINDS)[number]["id"];

export interface AreaCoverage {
  id: string;
  name: string;
  /** Active venues filed here. */
  held: number;
  /** Of those, the ones a plan can actually use: priced, free, or priced at the door. */
  plannable: number;
  /** What Admin's No price page lists here: withheld from every plan until somebody gives it a price. */
  waiting: number;
  byKind: Record<CoverageKind, number>;
  /**
   * Plannable venues a plan here can actually use: in the area, or within the
   * default reach of its middle, exactly as the planner keeps them. La holds
   * two but reaches into Labone and Osu, and plans fine.
   */
  reach: number;
  reachByKind: Record<CoverageKind, number>;
  /**
   * Too little within reach to fill an outing. Checked against
   * scripts/reach-check: every area that failed requests had five or fewer
   * within reach, and somewhere with nowhere to eat, or with nothing to go on
   * to after eating, fails an evening however many restaurants it has.
   */
  thin: boolean;
  /**
   * Thin now, and pricing what it already holds would be enough to fill an
   * outing: the cheapest fix there is, since nobody has to find anything.
   */
  fixedByPricing: boolean;
}

/**
 * What each area holds, counted the way the planner counts it.
 *
 * The planner withholds a venue with no price (no menu rows, no real average,
 * or a source of "unknown"), so a neighbourhood with ten venues and eight of
 * them unpriced plans like a neighbourhood with two. Counting only active rows
 * would call it covered; this says it has two and eight waiting.
 */
export interface PlannableFacts {
  id: string;
  type: string;
  is_free: boolean | null;
  price_source: string | null;
  avg_cost_per_person_ghs: number | null;
  menu_shared_from: string | null;
  entry_fee_ghs?: number | null;
}

/**
 * Whether the planner could put this venue in a plan: the same test the
 * planner applies (matching.ts), so an area counted as live really can be
 * planned. Free to visit, a door price (a weekly cover or a recorded entry,
 * 0075), or a real price from a menu or an average.
 */
export function isPlannable(v: PlannableFacts, hasMenu: Set<string>, byDoor: Set<string>): boolean {
  if (freeToVisit(v)) return true;
  if (byDoor.has(v.id)) return true;
  if (v.entry_fee_ghs != null) return true;
  if (v.price_source === "unknown") return false;
  const menu = hasMenu.has(v.menu_shared_from || v.id) || hasMenu.has(v.id);
  if (avgIsNotAPrice(v as never, menu)) return false;
  return Number(v.avg_cost_per_person_ghs) > 0 || menu;
}

/**
 * The venues with a dish at a price. One of each venue's dishes is asked for,
 * in one go: every dish on file used to be read to find them, 28 pages one
 * after another.
 */
export async function pricedMenus(supabase: SupabaseClient): Promise<Set<string>> {
  const rows = await fetchAllRows<{ id: string }>((a, b) =>
    supabase.from("venues").select("id, menu_items!inner(id)").gt("menu_items.price_ghs", 0).limit(1, { referencedTable: "menu_items" }).order("id").range(a, b)
  );
  return new Set(rows.map((r) => r.id));
}

/**
 * The areas with at least one venue a plan could use, for the app's
 * "where" lists, and how many such venues each has, so a list can start with
 * the busy ones. Listing an area with only unpriced venues in it offers a
 * place that can only answer "we could not plan that".
 */
export async function liveAreas(supabase: SupabaseClient): Promise<{ id: string; name: string; city: string; places: number }[]> {
  const [{ data: areas }, venues, hasMenu, covers] = await Promise.all([
    supabase.from("areas").select("id, name, city").order("name"),
    fetchAllRows<PlannableFacts & { area_id: string | null }>((a, b) =>
      supabase
        .from("venues")
        .select("id, area_id, type, is_free, price_source, avg_cost_per_person_ghs, menu_shared_from, entry_fee_ghs")
        .eq("is_active", true)
        .order("id")
        .range(a, b)
    ),
    pricedMenus(supabase),
    fetchAllRows<{ venue_id: string }>((a, b) =>
      supabase.from("venue_schedules").select("venue_id").not("cover_ghs", "is", null).order("id").range(a, b)
    ),
  ]);
  const byDoor = new Set(covers.map((c) => c.venue_id));
  const live = new Map<string, number>();
  for (const v of venues) if (v.area_id && isPlannable(v, hasMenu, byDoor)) live.set(v.area_id, (live.get(v.area_id) ?? 0) + 1);
  return ((areas ?? []) as { id: string; name: string; city: string | null }[])
    .filter((a) => live.has(a.id))
    .map((a) => ({ id: a.id, name: a.name, city: a.city || "Accra", places: live.get(a.id) ?? 0 }));
}

/** What areaCoverage needs to know about a place. Stays are never a stop on an outing: leave them out. */
export interface CoverageVenue extends PlannableFacts {
  area_id: string | null;
  lat: number | null;
  lng: number | null;
  is_active: boolean | null;
  business_status: string | null;
}

/** The middle of each area, from the places in it with a pin. */
export function areaMiddles(venues: Pick<CoverageVenue, "area_id" | "lat" | "lng">[]): Map<string, { lat: number; lng: number }> {
  const sums = new Map<string, { lat: number; lng: number; n: number }>();
  for (const v of venues) {
    if (!v.area_id || v.lat == null || v.lng == null) continue;
    const s = sums.get(v.area_id) ?? { lat: 0, lng: 0, n: 0 };
    s.lat += Number(v.lat);
    s.lng += Number(v.lng);
    s.n++;
    sums.set(v.area_id, s);
  }
  return new Map([...sums].map(([id, s]) => [id, { lat: s.lat / s.n, lng: s.lng / s.n }]));
}

/**
 * Worked out from rows the page has read already: `every` place on file
 * (switched off or not, stays aside), whose menus are held, and who charges
 * at the door on some days. It used to read the whole catalogue and every
 * dish in it for itself: 28 pages of menu rows, one after another.
 */
export function areaCoverage(areas: { id: string; name: string }[], every: CoverageVenue[], hasMenu: Set<string>, byDoor: Set<string>): AreaCoverage[] {
  const venues = every.filter((v) => v.is_active);
  const plannable = (v: CoverageVenue) => isPlannable(v, hasMenu, byDoor);

  const out = new Map<string, AreaCoverage>();
  for (const a of areas) {
    out.set(a.id, {
      id: a.id,
      name: a.name,
      held: 0,
      plannable: 0,
      waiting: 0,
      byKind: { eat: 0, drinks: 0, do: 0, sweet: 0 },
      reach: 0,
      reachByKind: { eat: 0, drinks: 0, do: 0, sweet: 0 },
      thin: true,
      fixedByPricing: false,
    });
  }
  for (const v of every) {
    const c = v.area_id ? out.get(v.area_id) : undefined;
    if (!c) continue;
    if (waitingOnPrice(v, hasMenu.has(v.menu_shared_from || v.id))) c.waiting++;
    if (!v.is_active) continue;
    c.held++;
    if (!plannable(v)) continue;
    c.plannable++;
    const kind = COVERAGE_KINDS.find((k) => (k.types as readonly string[]).includes(v.type));
    if (kind) c.byKind[kind.id]++;
  }
  // Every venue's position: its own pin, or its area's middle, the stand-in the planner uses.
  const middles = areaMiddles(venues);
  const middle = (areaId: string | null) => (areaId ? (middles.get(areaId) ?? null) : null);
  const placed = venues.map((v) => ({
    area: v.area_id,
    priced: plannable(v),
    kind: COVERAGE_KINDS.find((k) => (k.types as readonly string[]).includes(v.type))?.id ?? null,
    at: v.lat != null && v.lng != null ? { lat: Number(v.lat), lng: Number(v.lng) } : middle(v.area_id),
  }));
  const thinGiven = (n: number, k: Record<CoverageKind, number>) =>
    n <= 5 || k.eat === 0 || k.drinks + k.do + k.sweet === 0;

  for (const c of out.values()) {
    const here = middle(c.id);
    // What it could reach with everything it holds itself priced, beside what it reaches now.
    let ifPriced = 0;
    const ifPricedByKind: Record<CoverageKind, number> = { eat: 0, drinks: 0, do: 0, sweet: 0 };
    for (const u of placed) {
      const inReach = u.area === c.id || (here != null && u.at != null && haversineKm(here, u.at) <= DEFAULT_RADIUS_KM);
      if (!inReach) continue;
      // Next door's unpriced places are next door's to price, so they don't count towards this one being fixed.
      if (u.priced || u.area === c.id) {
        ifPriced++;
        if (u.kind) ifPricedByKind[u.kind]++;
      }
      if (!u.priced) continue;
      c.reach++;
      if (u.kind) c.reachByKind[u.kind]++;
    }
    c.thin = thinGiven(c.reach, c.reachByKind);
    c.fixedByPricing = c.thin && !thinGiven(ifPriced, ifPricedByKind);
  }
  return [...out.values()];
}
