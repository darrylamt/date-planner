import { MENU_ONLY_TYPES, avgIsNotAPrice } from "../../budget";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "../../fetchAll";
import { isOpenAt, parsePeriods, weekdayOf, describeDay } from "../../hours";
import type { MenuItem, Venue } from "../../types";
import { byTheGlass } from "../../bottles";
import { compact, fold } from "../../fold";

/**
 * Something somebody asked for that Duro does not hold (0108): a place by
 * name, an area, a dish, an event. Recorded so the catalogue is filled from
 * what people ask. Anonymous, and never allowed to fail a search: true only
 * when the row was written, so the reply says "noted" only when it was.
 */
export async function noteMiss(
  admin: SupabaseClient,
  kind: "place" | "area" | "dish" | "event",
  query: string,
  area?: string | null
): Promise<boolean> {
  const q = query.trim().slice(0, 200);
  // The smoke tests ask for things nobody serves on purpose; those are not demand.
  if (!q || process.env.DURO_SMOKE) return false;
  try {
    const { error } = await admin.from("chat_misses").insert({ kind, query: q, area: area?.trim().slice(0, 120) || null });
    return !error;
  } catch {
    return false;
  }
}

/** Said after an empty search, only when noteMiss wrote the row. */
export const NOTED = " It has been noted for the Duro team so they can add it: you may say so in a few words.";

/**
 * The pieces every catalogue tool needs, in one place so they cannot drift
 * apart between tools. Each of these encodes a rule this codebase has already
 * paid to learn.
 */

/**
 * Which venue's menu prices this one.
 *
 * The Honeysuckle has five locations and one menu, held once on the Osu row.
 * Miss this and four of the five read as having no menu at all, which is the
 * same as not being in the catalogue. Note that /api/venues/[id] and the
 * mobile fetchMenu both skip it and are not templates to copy.
 *
 * One level only, enforced by a trigger in 0024, so this is a lookup and not
 * a walk.
 */
export function menuOwnerOf(v: Pick<Venue, "id" | "menu_shared_from">): string {
  return v.menu_shared_from || v.id;
}

/**
 * Every menu row for these venues, addressed to the venue that will serve it.
 *
 * Paged, because PostgREST caps an unbounded select at a thousand and a
 * truncated menu does not fail: it silently prices from whichever half
 * arrived. The Honeysuckle alone is 182 rows.
 */
export async function menusFor(
  supabase: SupabaseClient,
  venues: Pick<Venue, "id" | "menu_shared_from">[]
): Promise<Map<string, MenuItem[]>> {
  const ownerIds = [...new Set(venues.map(menuOwnerOf))];
  if (!ownerIds.length) return new Map();

  /*
   * "*" rather than a named column list, unlike the venues table. menu_items
   * has no revoked columns to work around, and a select string held in a
   * variable defeats the client's row inference, which is the same reason
   * matching.ts writes this query out in full.
   */
  /*
   * In batches of 150 ids. All at once, estimate_budget's whole-catalogue
   * read made a 21,000-character address that the server refused (found
   * 13 Nov 2026, once the catalogue passed about 500 places).
   */
  const batches: string[][] = [];
  for (let i = 0; i < ownerIds.length; i += 150) batches.push(ownerIds.slice(i, i + 150));
  const rows = (
    await Promise.all(
      batches.map((ids) => fetchAllRows<MenuItem>((from, to) => supabase.from("menu_items").select("*").in("venue_id", ids).order("id").range(from, to)))
    )
  ).flat();

  const byOwner = new Map<string, MenuItem[]>();
  for (const m of rows) {
    const list = byOwner.get(m.venue_id) ?? [];
    list.push(m);
    byOwner.set(m.venue_id, list);
  }

  // Re-addressed to the branch, so a caller holding two branches gets two
  // sets rather than one shared by id.
  const byVenue = new Map<string, MenuItem[]>();
  for (const v of venues) {
    byVenue.set(v.id, byOwner.get(menuOwnerOf(v)) ?? []);
  }
  return byVenue;
}

/**
 * Does the catalogue hold a price for this venue at all?
 *
 * Free is a known price of nothing. Unpriced is the absence of a price, and it
 * is withheld rather than shown as free: left in, an unpriced venue is the
 * cheapest thing in every search, wins constantly, and quietly makes the whole
 * budget meaningless. `price_source = 'unknown'` is withheld even when a
 * number exists, because an estimate is a claim and unknown is the refusal to
 * make one.
 */
export function isPriced(v: Venue, menuItemCount: number): boolean {
  if (v.is_free === true) return true;
  if (v.price_source === "unknown") return false;
  // An estimate is quoted as a range here, though plans leave a place to eat
  // out until its menu arrives (see avgIsNotAPrice).
  if (v.price_source === "estimated" && Number(v.avg_cost_per_person_ghs) > 0) return true;
  if (avgIsNotAPrice(v, menuItemCount > 0)) return false;
  return Number(v.avg_cost_per_person_ghs) > 0 || menuItemCount > 0;
}

export type PriceNote =
  | { basis: "free" }
  | { basis: "menu"; typical_per_person_ghs: number; mains_ghs?: [number, number] }
  | { basis: "estimated"; per_person_range_ghs: [number, number] }
  | { basis: "unknown" };

/**
 * What this place costs, said only as precisely as we actually know.
 *
 * An estimate becomes a range rather than a figure. Presenting a guess to the
 * cedi is the same lie as an invented price, only better dressed, and
 * price_spread exists so the width of the guess travels with it.
 */
export function describePrice(v: Venue, menu: MenuItem[]): PriceNote {
  if (v.is_free) return { basis: "free" };
  if (v.price_source === "unknown") return { basis: "unknown" };

  const avg = Number(v.avg_cost_per_person_ghs) || 0;

  if (v.price_source === "estimated" && avg > 0) {
    const spread = Number(v.price_spread) || 0.3;
    return {
      basis: "estimated",
      per_person_range_ghs: [
        Math.round(avg * (1 - spread)),
        Math.round(avg * (1 + spread)),
      ],
    };
  }

  /*
   * The menu before the figure typed in beside it (27 Dec 2026). That was the
   * other way round, and eight places with a real menu were quoted at the
   * import's GHS 100: SOHO, where a main is 395, and Kaya, where it is 245.
   */
  const mains = mainsRange(menu, v.type);
  const typical = typicalPlate(menu, v.type);
  if (mains && typical) return { basis: "menu", typical_per_person_ghs: typical, mains_ghs: mains };
  // A place to eat is priced from its menu; with nothing to eat on it there is no price to say.
  if (avg > 0 && !avgIsNotAPrice(v, false)) return { basis: "menu", typical_per_person_ghs: avg };
  return { basis: "unknown" };
}

/*
 * Which part of the menu says what a visit costs, by kind of place, the first
 * that has anything in it (27 Dec 2026).
 *
 * One order did for everywhere, with "other" second, and "other" is what is
 * left over: toppings, shisha, corkage, a photographer. So Snowman, whose
 * waffles are 65, was GHS 10 a head because a cone is 10; a club was the price
 * of its shisha; and an Indian restaurant with only its drinks on file was the
 * corkage. A restaurant with nothing to eat on file has no price to say.
 */
type Category = MenuItem["category"];
const PRICED_BY: Record<string, Category[]> = {
  restaurant: ["main", "starter", "dessert"],
  cafe: ["main", "starter", "other", "drink", "dessert"],
  dessert: ["dessert", "main", "drink"],
  lounge: ["main", "drink", "starter", "other", "dessert"],
  activity: ["activity", "other", "main", "starter", "drink", "dessert"],
};
const pricedBy = (type: string | null | undefined): Category[] =>
  type === "outdoor" || type === "wellness" ? PRICED_BY.activity : (PRICED_BY[String(type ?? "")] ?? ["main", "starter", "other", "activity", "drink", "dessert"]);

const CHILD = /\b(kids?|child|children|infants?|toddlers?|under[- ]?\d+)\b/i;

/**
 * What one person pays for each thing in one part of the menu, cheapest first.
 * Drinks by the glass, not the bottle. Entry and activities at the grown-up
 * price where both are listed. Where everything is for a group (a padel court
 * for four), each one's share.
 */
function perPerson(menu: MenuItem[], category: Category): number[] {
  const covers = (m: MenuItem) => Math.max(1, Number(m.covers_people ?? 1));
  const priced = menu.filter((m) => m.category === category && Number(m.price_ghs) > 0);
  let own = priced.filter((m) => covers(m) === 1);
  if (category === "drink") own = byTheGlass(own);
  if (category === "activity") {
    const grown = own.filter((m) => !CHILD.test(m.name ?? ""));
    if (grown.length) own = grown;
  }
  return (own.length ? own.map((m) => Number(m.price_ghs)) : priced.map((m) => Number(m.price_ghs) / covers(m))).sort((a, b) => a - b);
}

/**
 * The median price in the part of the menu that prices this kind of place.
 *
 * The middle plate, not the middle of the range: halfway between the cheapest
 * and the dearest put Mood Bar at GHS 725 a head, because its dearest "main"
 * is a GHS 1,300 platter for the table. The median moves for nobody.
 */
export function typicalPlate(menu: MenuItem[], type?: string | null): number | null {
  for (const category of pricedBy(type)) {
    const median = medianPrice(menu, category);
    if (median != null) return median;
  }
  return null;
}

/** The median of one category's prices, one per person, or null with none. */
export function medianPrice(menu: MenuItem[], category: Category): number | null {
  const prices = perPerson(menu, category);
  if (!prices.length) return null;
  const mid = Math.floor(prices.length / 2);
  return Math.round(prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2);
}

/**
 * What a plate here runs to, from the same part of the menu as typicalPlate.
 *
 * Falls through the categories rather than insisting on mains: a cocktail bar
 * answering "we have no mains" is a worse answer than "drinks are 60 to 120".
 */
export function mainsRange(menu: MenuItem[], type?: string | null): [number, number] | null {
  for (const category of pricedBy(type)) {
    const prices = perPerson(menu, category);
    if (!prices.length) continue;
    // Trimmed, so one outlying seafood platter does not become the range.
    return [Math.round(prices[Math.floor(prices.length * 0.1)]), Math.round(prices[Math.floor(prices.length * 0.9)])];
  }
  return null;
}

export type OpenState = "open" | "closed" | "unknown";

/**
 * Open, shut, or not known, and never the three collapsed into two.
 *
 * Most of the catalogue has no hours on file. Reading that as "closed" empties
 * a search; reading it as "open" sends someone to a locked door. It is a third
 * answer and the model is told to say it out loud.
 */
export function openStateAt(v: Venue, dateISO: string, time?: string): OpenState {
  const periods = parsePeriods(v.opening_periods);
  if (!periods) return "unknown";

  const weekday = weekdayOf(dateISO);
  if (weekday === null) return "unknown";

  const minute = time ? minutesOfDay(time) : null;
  if (minute === null) {
    // No time asked about, so the question is only whether it opens that day.
    for (let m = 0; m < 1440; m += 30) {
      if (isOpenAt(periods, weekday, m)) return "open";
    }
    return "closed";
  }

  const state = isOpenAt(periods, weekday, minute);
  return state === null ? "unknown" : state ? "open" : "closed";
}

/** Hours for one day, in words, or "not known". */
export function hoursOn(v: Venue, dateISO: string): string {
  const weekday = weekdayOf(dateISO);
  if (weekday === null) return "not known";
  return describeDay(parsePeriods(v.opening_periods), weekday);
}

export function minutesOfDay(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/**
 * A venue as the model should see it in a list.
 *
 * Deliberately small. A search returning full rows is the single easiest way
 * to make every later turn in the conversation expensive, because the whole
 * result is resent as history on every request that follows it.
 */
export interface CompactVenue {
  id: string;
  name: string;
  /**
   * The description's first sentence, where there is one.
   *
   * Null means nobody has written one, which the model should treat as an
   * unknown rather than as a dull venue.
   */
  blurb: string | null;
  area: string;
  type: Venue["type"];
  price: PriceNote;
  vibes: string[];
  /** Null means nobody has recorded it, which is not the same as "both". */
  cuisine: Venue["cuisine"];
  /** Specific kitchens. Empty means unrecorded, not "from nowhere". */
  serves?: string[];
  open?: OpenState;
  /** Only when the caller asked about a specific day. */
  hours?: string;
  /** Present only for a venue that borrows another's menu. */
  menu_from?: string;
}

export function compactVenue(
  v: Venue,
  menu: MenuItem[],
  opts: { date?: string; time?: string; ownerName?: string } = {}
): CompactVenue {
  const row: CompactVenue = {
    id: v.id,
    name: v.name,
    /*
     * One sentence, not the whole description.
     *
     * The concierge chooses between eight of these at once and was doing it
     * on a name, a price and three vibe words, so 184 descriptions written
     * for exactly this decision were invisible unless it drilled into a venue
     * one at a time. The first sentence is where a description says what the
     * place is; the rest is usually what it serves, which the menu sample
     * already covers.
     */
    blurb: firstSentence(v.description),
    area: v.areas?.name ?? "",
    type: v.type,
    price: describePrice(v, menu),
    vibes: v.vibe_tags ?? [],
    // The vibes above are the evening's; this is how it feels before six.
    ...(v.day_energy ? { by_day: v.day_energy } : {}),
    cuisine: v.cuisine ?? null,
    ...(v.cuisines?.length ? { serves: v.cuisines } : {}),
  };
  if (opts.date) {
    row.open = openStateAt(v, opts.date, opts.time);
    row.hours = hoursOn(v, opts.date);
  }
  if (opts.ownerName) row.menu_from = opts.ownerName;
  return row;
}


/**
 * The first sentence of a description, capped.
 *
 * Capped as well as cut, because a description written as one long sentence
 * would otherwise arrive whole and this runs eight times per search against a
 * model that is paid by the token.
 */
function firstSentence(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  const end = t.search(/[.!?](\s|$)/);
  const one = end === -1 ? t : t.slice(0, end + 1);
  return one.length > 150 ? one.slice(0, 147).trimEnd() + "\u2026" : one;
}

/** What people call an area that is on file under another name. */
const CALLED: Record<string, string> = { labadi: "la" };
const inWords = (s: string) => ` ${fold(s).replace(/[^a-z0-9]+/g, " ").trim()} `;

/**
 * Whether an area is one of those asked for: its name, whole words of it, or
 * enough of one to be that word ("airport", "cantonment"), and an area inside
 * a longer phrase ("Spintex Road", "Osu, Accra"). Letters in the middle of a
 * word are not enough: asking for Labone brought in La, and asking for Osu
 * brought in Shai Osudoku (31 Dec 2026).
 */
export function areaAsked(name: string | null | undefined, wanted: string[]): boolean {
  if (!name?.trim()) return false;
  const area = inWords(name);
  return wanted.some((asked) => {
    const said = inWords(asked);
    const word = said.trim();
    if (!word) return false;
    return compact(name) === compact(asked) || CALLED[word] === area.trim() || area.includes(word.length < 4 ? said : ` ${word}`) || said.includes(area);
  });
}

/**
 * The words somebody searched with, as patterns that match the start of a word.
 *
 * Start of a word, not anywhere: a plain substring test found "live" inside
 * "delivers" and listed a bowling alley under live music. Each word carries
 * its alternatives, and a word counts once however many of them match.
 */
export function keywordPatterns(text: string | undefined, stop: Set<string>, also: Record<string, string[]>): RegExp[][] {
  // Folded first: "crème" split on its accent into "cr" and "me" and found nothing.
  return fold(text)
    .split(/[^a-z0-9']+/)
    .filter((w) => w.length >= 3 && !stop.has(w))
    .map((w) =>
      [w.length > 4 ? w.replace(/s$/, "") : w, ...(also[w] ?? [])].map(
        (alt) => new RegExp(`(^|[^a-z0-9])${alt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i")
      )
    );
}

/** How many of the searched words the text matches. */
export function keywordHits(patterns: RegExp[][], text: string): number {
  const plain = fold(text);
  return patterns.filter((alts) => alts.some((re) => re.test(plain))).length;
}
