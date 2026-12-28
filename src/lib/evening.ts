import type { SupabaseClient } from "@supabase/supabase-js";
import { isOpenThroughout, parsePeriods } from "./hours";
import { menuPath } from "./menuPage";
import { clock, minutesOf, skyAt, type Sky } from "./sky";
import { estimateHop } from "./transport";

/**
 * The evenings on the front page, itemised (owner, 28 Dec 2026).
 *
 * The places and what is ordered are picked by hand; everything that is a
 * claim is read when the page is made: the prices from the menus, the hours,
 * the photos, and the rides by the sum the planner itself uses. A place that
 * has closed, changed its hours or taken a dish off its menu takes its
 * evening off the page, because the one thing this page cannot do is quote a
 * price nobody will charge.
 */
type Order = { dish: string; qty: number; say?: string };
type Pick = { venue: string; start: string; mins: number; what: string; order: Order[]; free?: string };
type Evening = { key: string; who: string; title: string; weekday: number; people: number; budget: number; stops: Pick[] };

const EVENINGS: Evening[] = [
  {
    key: "two",
    who: "Two of you",
    title: "Saturday, for two",
    weekday: 6,
    people: 2,
    budget: 800,
    stops: [
      {
        venue: "7fcb34ba-b5b4-446e-a823-f4deb956f640",
        start: "18:30",
        mins: 105,
        what: "Dinner at RITUAL",
        order: [
          { dish: "Groundnut Soup Ramen", qty: 1 },
          { dish: "Chicken Katsu Curry", qty: 1 },
          { dish: "Pineapple and Ginger Spritz", qty: 2, say: "Pineapple & Ginger Spritz" },
        ],
      },
      { venue: "d4000b4b-a452-4bc7-9cd1-ef075e288afc", start: "20:30", mins: 75, what: "Drinks at Alley Bar", order: [{ dish: "ALLEY ORANGE & PASSION MOJITO", qty: 2, say: "Orange & Passion Mojito" }] },
      { venue: "7206a7bf-27d2-4e5e-b232-cc2e1442bc6f", start: "22:00", mins: 45, what: "Gelato at Pinocchio", order: [{ dish: "Gelato scoop", qty: 2, say: "scoops of gelato" }] },
    ],
  },
  {
    key: "six",
    who: "Six of you",
    title: "A birthday, for six",
    weekday: 6,
    people: 6,
    budget: 2400,
    stops: [
      { venue: "109cb4c7-740a-41d7-88f7-3fd763766c49", start: "17:00", mins: 75, what: "Laser tag at Cypher Zone", order: [{ dish: "Laser Tag", qty: 6, say: "Laser tag" }] },
      {
        venue: "37df36b2-418b-4c46-8e7c-5d115ae1e75d",
        start: "18:45",
        mins: 75,
        what: "Burgers at Junkies",
        order: [
          { dish: "Beef Burger", qty: 6, say: "Beef burgers" },
          { dish: "French Fries", qty: 3, say: "French fries, to share" },
        ],
      },
      { venue: "bf07b1a5-dc98-492c-80de-96556c99e524", start: "20:30", mins: 120, what: "Drinks at Shuko", order: [{ dish: "Gin Basil Smash", qty: 6 }] },
    ],
  },
  {
    key: "one",
    who: "Just you",
    title: "Sunday, on your own",
    weekday: 0,
    people: 1,
    budget: 350,
    stops: [
      {
        venue: "0de69109-0000-4778-9a2f-86a4b0c12394",
        start: "10:30",
        mins: 75,
        what: "Coffee at Blossom",
        order: [
          { dish: "Hazelnut Flat White", qty: 1 },
          { dish: "Butterfluff Croissant", qty: 1 },
        ],
      },
      { venue: "bdf0d389-339e-4ae2-9e33-4db872425edb", start: "12:45", mins: 90, what: "Lunch at Kukun", order: [{ dish: "CHICKEN AND JOLLOF RICE", qty: 1, say: "Chicken and jollof rice" }] },
      { venue: "1a5de2ae-360b-4269-95e2-477ada37c8b2", start: "15:00", mins: 75, what: "Paintings at Tiga", order: [], free: "A look round the gallery" },
    ],
  },
];

export type BillLine = { label: string; price: number };
export type BillStop = {
  at: string;
  half: "AM" | "PM";
  sky: Sky;
  what: string;
  /** The place's full name, for the photo's description. */
  name: string;
  area: string | null;
  /** Its menu page, when it has one. */
  href: string | null;
  image: string;
  lines: BillLine[];
  ride: { to: string; mins: number; cars: number; price: number } | null;
};
export type Bill = { key: string; who: string; title: string; budget: number; total: number; stops: BillStop[] };

type Row = {
  id: string;
  name: string;
  image_url: string | null;
  opening_periods: unknown;
  lat: number | null;
  lng: number | null;
  menu_shared_from: string | null;
  is_free: boolean | null;
  areas: { name: string } | null;
};

/** The place's short name, as the headline above it says it: "Dinner at RITUAL" -> "RITUAL". */
const after = (what: string) => what.replace(/^.*? at /, "");

export async function loadEvenings(db: SupabaseClient): Promise<Bill[]> {
  const ids = [...new Set(EVENINGS.flatMap((e) => e.stops.map((s) => s.venue)))];
  const venues = await db.from("venues").select("id, name, image_url, opening_periods, lat, lng, menu_shared_from, is_free, areas(name)").eq("is_active", true).in("id", ids);
  if (venues.error) return [];
  const byId = new Map(((venues.data ?? []) as unknown as Row[]).map((v) => [v.id, v]));
  const source = (v: Row) => v.menu_shared_from || v.id;
  const dishes = [...new Set(EVENINGS.flatMap((e) => e.stops.flatMap((s) => s.order.map((o) => o.dish))))];
  const menu = await db.from("menu_items").select("venue_id, name, price_ghs").in("venue_id", [...new Set([...byId.values()].map(source))]).in("name", dishes).gt("price_ghs", 0);
  if (menu.error) return [];
  // The same dish twice on a menu (two sizes under one name) is quoted at the dearer: never less than they'd be asked for.
  const price = new Map<string, number>();
  for (const m of (menu.data ?? []) as { venue_id: string; name: string; price_ghs: number }[]) {
    const k = `${m.venue_id} ${m.name}`;
    price.set(k, Math.max(price.get(k) ?? 0, Number(m.price_ghs)));
  }

  const bills: Bill[] = [];
  for (const e of EVENINGS) {
    const cars = Math.ceil(e.people / 4);
    const stops: BillStop[] = [];
    let total = 0;
    for (const [i, s] of e.stops.entries()) {
      const v = byId.get(s.venue);
      const open = v ? isOpenThroughout(parsePeriods(v.opening_periods), e.weekday, minutesOf(s.start) ?? 0, s.mins) : false;
      if (!v?.image_url || open === false) break;
      const lines: BillLine[] = [];
      for (const o of s.order) {
        const each = price.get(`${source(v)} ${o.dish}`);
        if (!each) break;
        lines.push({ label: o.qty > 1 ? `${o.qty} ${o.say ?? o.dish}` : (o.say ?? o.dish), price: Math.round(each * o.qty) });
      }
      if (lines.length < s.order.length) break;
      if (s.free) {
        if (!v.is_free) break;
        lines.push({ label: s.free, price: 0 });
      }
      const next = e.stops[i + 1];
      const nextRow = next ? byId.get(next.venue) : null;
      const hop = next && nextRow ? estimateHop(v, nextRow) : null;
      const ride = hop && next ? { to: after(next.what), mins: hop.mins, cars, price: hop.cost_ghs * cars } : null;
      total += lines.reduce((n, l) => n + l.price, 0) + (ride?.price ?? 0);
      const { at, half } = clock(s.start);
      stops.push({ at, half, sky: skyAt(s.start), what: s.what, name: v.name, area: v.areas?.name ?? null, href: s.order.length ? menuPath(v.id, v.name, v.areas?.name) : null, image: v.image_url, lines, ride });
    }
    if (stops.length < e.stops.length) continue;
    // Prices rise: what they have to spend is never less than what it comes to.
    bills.push({ key: e.key, who: e.who, title: e.title, budget: Math.max(e.budget, Math.ceil(total / 50) * 50), total, stops });
  }
  return bills;
}
