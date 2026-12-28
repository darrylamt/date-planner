import { compact, fold } from "./fold";
import { saidTime } from "./hours";

/**
 * A venue's dishes set out the way a menu is printed (owner, 28 Dec 2026:
 * every public page redesigned).
 *
 * The page used to be five blocks, each sorted by price: more than half of
 * the catalogue is drinks, so "Drinks" was seventy cards with a bottle of
 * Champagne between two waters. Here a menu has the chapters a menu has
 * (starters, mains, cocktails, wine…), a long chapter is broken up by what the
 * dish is, and the same gin by the shot and by the bottle is one line with two
 * prices, not two lines.
 *
 * What a dish is comes from Gemini's reading of it (0096). One it has not
 * read keeps its category and goes with "More".
 */
export interface SheetItem {
  name: string;
  category: string;
  price_ghs: number | string;
  notes: string | null;
  image_url?: string | null;
  dish_role?: string | null;
  dish_type?: string | null;
  drink_kind?: string | null;
  meal_time?: string | null;
  covers_people?: number | null;
  available_days?: number[] | null;
  available_from_minute?: number | null;
  available_to_minute?: number | null;
}

export interface SheetPrice {
  /** "bottle", "large", "4 pieces"; null when the menu gives one price. */
  label: string | null;
  price: number;
}
export interface SheetRow {
  name: string;
  note: string | null;
  prices: SheetPrice[];
}
export interface SheetGroup {
  title: string | null;
  /** The sizes every row of the group comes in, for a heading over the figures ("shot", "bottle"). Empty when they differ. */
  sizes: string[];
  rows: SheetRow[];
}
export interface Chapter {
  id: string;
  title: string;
  /** The dishes there is a photo of, set above the list. */
  pictures: { name: string; price: number; url: string }[];
  groups: SheetGroup[];
}

/**
 * What the bar above a menu lists: its chapters. A spa has only one, so there
 * it is the headings inside it (waxing, massage…).
 */
export function tabsOf(chapters: Chapter[]): { id: string; title: string }[] {
  const only = chapters.length === 1 ? chapters[0].groups.filter((g) => g.title) : [];
  return only.length > 1 ? only.map((g) => ({ id: groupId(chapters[0], g), title: g.title! })) : chapters.map(({ id, title }) => ({ id, title }));
}
export const groupId = (c: Chapter, g: SheetGroup) => `${c.id}-${c.groups.indexOf(g) + 1}`;

/** The columns of menu_items this needs. */
export const SHEET_COLUMNS =
  "name, category, price_ghs, notes, image_url, dish_role, dish_type, drink_kind, meal_time, covers_people, available_days, available_from_minute, available_to_minute, updated_at";

/* ── What a dish is called ────────────────────────────────────────── */

/** A dish typed in capitals, in ordinary case; anything else as written. */
export const dishName = (n: string) =>
  (n.length > 3 && n === n.toUpperCase() && /[A-Z]/.test(n) ? n.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_m, a, b) => a + b.toUpperCase()) : n).replace(/\s+/g, " ").trim();

const FOOD: Record<string, string> = {
  soup: "Soups",
  salad: "Salads",
  sandwich: "Sandwiches and wraps",
  wrap_shawarma: "Sandwiches and wraps",
  burger: "Burgers",
  pizza: "Pizza",
  pasta: "Pasta",
  rice_dish: "Rice",
  noodles: "Noodles",
  swallow: "Banku, fufu and kenkey",
  stew_curry: "Stews and curries",
  grill: "From the grill",
  steak: "Steaks",
  seafood_plate: "Fish and seafood",
  sushi: "Sushi",
  platter: "Platters",
  wings: "Wings",
  finger_food: "Small bites",
  bread: "Bread",
  eggs: "Eggs",
  pancakes_waffles: "Pancakes and waffles",
  pastry: "Pastries",
  cake: "Cakes",
  ice_cream: "Ice cream",
  kids_meal: "For children",
  side_starch: "Rice, chips and plantain",
  vegetables: "Vegetables",
};

/** Each kind of drink: its chapter, and its heading there. */
const DRINK: Record<string, [chapter: string, title: string]> = {
  cocktail: ["cocktails", "Cocktails"],
  mocktail: ["cocktails", "Without alcohol"],
  local_beer: ["beer", "Beer"],
  imported_beer: ["beer", "Beer"],
  craft_beer: ["beer", "Beer"],
  cider: ["beer", "Cider"],
  red_wine: ["wine", "Red"],
  white_wine: ["wine", "White"],
  rose_wine: ["wine", "Rosé"],
  sparkling_wine: ["wine", "Sparkling"],
  champagne: ["wine", "Champagne"],
  whisky: ["spirits", "Whisky"],
  brandy_cognac: ["spirits", "Cognac and brandy"],
  gin: ["spirits", "Gin"],
  vodka: ["spirits", "Vodka"],
  rum: ["spirits", "Rum"],
  tequila: ["spirits", "Tequila"],
  liqueur: ["spirits", "Liqueurs"],
  shot: ["spirits", "Shots"],
  coffee: ["hot", "Coffee"],
  iced_coffee: ["hot", "Iced coffee"],
  hot_tea: ["hot", "Tea"],
  iced_tea: ["hot", "Tea"],
  hot_chocolate: ["hot", "Hot chocolate"],
  fresh_juice: ["soft", "Juices and smoothies"],
  smoothie: ["soft", "Juices and smoothies"],
  milkshake: ["soft", "Milkshakes"],
  local_drink: ["soft", "Local drinks"],
  palm_wine: ["soft", "Local drinks"],
  soda: ["soft", "Soft drinks"],
  malt: ["soft", "Soft drinks"],
  energy_drink: ["soft", "Soft drinks"],
  bottled_juice: ["soft", "Soft drinks"],
  still_water: ["soft", "Water"],
  sparkling_water: ["soft", "Water"],
};
/** The order drinks are printed in, whatever a place sells most of. Food goes by what there is most of: a pizzeria opens with pizza. */
const DRINK_ORDER = [...new Set(Object.values(DRINK).map(([, title]) => title))];

/** A spa's list, which has no kinds of its own to go by: the first of these its name answers to. */
const TREATMENTS: [RegExp, string][] = [
  [/package|journey|escape|retreat|couple|ritual/i, "Packages"],
  [/\bwax/i, "Waxing"],
  [/lash|brow/i, "Lashes and brows"],
  [/massage|reflex|shiatsu|hot stone|deep tissue/i, "Massage"],
  [/facial|peel|dermaplan|acne|microneedl/i, "Facials"],
  [/manicure|pedicure|nail|polish|acrylic|gel\b|french tip/i, "Nails"],
  [/scrub|wrap|hammam|steam|sauna|exfoliat/i, "Scrubs and wraps"],
];

const TITLES: Record<string, string> = {
  activity: "What to do",
  breakfast: "Breakfast",
  starters: "Starters",
  mains: "Mains",
  sides: "Sides and extras",
  sweet: "Desserts",
  cocktails: "Cocktails",
  beer: "Beer and cider",
  wine: "Wine",
  spirits: "Spirits",
  hot: "Coffee and tea",
  soft: "Soft drinks",
  drinks: "Drinks",
  more: "More",
};
const DRINK_CHAPTERS = ["cocktails", "beer", "wine", "spirits", "hot", "soft"];
const ORDER = ["breakfast", "starters", "mains", "sides", "sweet", ...DRINK_CHAPTERS, "drinks", "activity", "more"];

const isDrink = (i: SheetItem) => i.category === "drink" || (i.dish_role === "drink" && i.category !== "activity");

function chapterOf(i: SheetItem, breakfast: boolean): string {
  if (i.category === "activity") return "activity";
  if (isDrink(i)) return (i.drink_kind && DRINK[i.drink_kind]?.[0]) || "drinks";
  if (i.meal_time === "breakfast" && breakfast) return "breakfast";
  const role = i.dish_role;
  if (i.category === "dessert" || role === "dessert" || role === "pastry") return "sweet";
  if (role === "side" || role === "addon") return "sides";
  if (i.category === "starter" || role === "starter" || role === "snack") return "starters";
  if (i.category === "main" || role === "main" || role === "light") return "mains";
  return "more";
}

/* ── Sizes ────────────────────────────────────────────────────────── */

/** What a menu puts in brackets that is a size; anything else there (a filling, a "v") is part of the name unless the same dish comes several ways. */
const SIZE =
  /^((small|large|half|full|big|mini) )?(bottle|shot|glass|pitcher|jug|jar|can|cup|tot|carafe|pot)$|^(small|medium|large|regular|big|mini|single|double|half|full|whole|kids|adults?|child|children|portion|plate|platter|box|peak|off-peak|per kg|per piece|per person)$|^\d+ (piece|pieces|slices?)$|^\d+(\.\d+)? ?(ml|cl|l|g|kg|mins?|minutes|hours?|hrs?)$|^box of \d+$/;
const SHORT: Record<string, string> = { s: "small", m: "medium", l: "large" };

/** "Hennessy VS (Bottle)" -> ["Hennessy VS", "bottle"]. */
function sized(name: string): [base: string, label: string | null] {
  const m = /^(.*\S)\s*\(([^()]{1,26})\)$/.exec(name);
  if (!m) return [name, null];
  const inside = m[2].trim().toLowerCase().replace(/\s+/g, " ");
  const said = SHORT[inside] ?? inside;
  if (/^(single shot|shot ?\/ ?\d+ ?ml|\d+ ?ml shot|shot \d+ ?ml)$/.test(said)) return [m[1], "shot"];
  const pieces = /^(\d+) ?(?:pcs?|pieces?)\.?$/.exec(said);
  if (pieces) return [m[1], pieces[1] === "1" ? "1 piece" : `${pieces[1]} pieces`];
  if (/^(by |per )?kg$/.test(said)) return [m[1], "per kg"];
  return [m[1], said];
}

/* ── When, and for how many ───────────────────────────────────────── */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function days(list: number[]): string | null {
  const on = [...new Set(list)].filter((d) => d >= 0 && d < 7).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); // the week from Monday
  if (!on.length || on.length === 7) return null;
  if (on.length === 1) return `${DAYS[on[0]]}s only`;
  const at = on.map((d) => (d + 6) % 7);
  if (on.length > 2 && at[at.length - 1] - at[0] === at.length - 1) return `${DAYS[on[0]]} to ${DAYS[on[on.length - 1]]}`;
  return `${on.slice(0, -1).map((d) => DAYS[d]).join(", ")} and ${DAYS[on[on.length - 1]]}`;
}

function whenServed(i: SheetItem): string | null {
  const from = i.available_from_minute;
  const to = i.available_to_minute;
  // Served all day but for the small hours is not worth a line.
  const allDay = from != null && from <= 420 && (to == null || to >= 1260);
  const hours = allDay ? null : from != null && to != null ? `${saidTime(from)} to ${saidTime(to)}` : from != null ? `from ${saidTime(from)}` : to != null ? `until ${saidTime(to)}` : null;
  const on = i.available_days?.length ? days(i.available_days) : null;
  const said = [on, hours].filter(Boolean).join(", ");
  return said ? said[0].toUpperCase() + said.slice(1) : null;
}

const SAID_HOW_MANY = /\b(serves?|for (two|three|four|\d)|couples?|persons?|people|sharing|\d players?)\b/i;

/** What stands under the name. A note that only repeats the name, the heading or the kind of drink is left out. */
function noteOf(i: SheetItem, name: string): string | null {
  const said = i.notes?.replace(/\s+/g, " ").replace(/\s+\/\s+/g, ", ").replace(/^[\s,./-]+|[\s,/-]+$/g, "") ?? "";
  const known = compact([name, i.drink_kind && DRINK[i.drink_kind]?.[1], i.drink_kind?.replace(/_/g, " "), i.dish_type && FOOD[i.dish_type], "whiskey cognac brandy beer lager wine bottle glass shot extra add-on"].filter(Boolean).join(" "));
  const words = fold(said).split(/[^a-z0-9]+/).filter(Boolean);
  const repeats = !words.length || words.every((w) => known.includes(w));
  const many = !isDrink(i) && (i.covers_people ?? 1) > 1 && !SAID_HOW_MANY.test(`${name} ${said}`) ? `For ${i.covers_people}` : null;
  return [repeats ? null : said, many, whenServed(i)].filter(Boolean).join(". ") || null;
}

/* ── Setting it out ───────────────────────────────────────────────── */

type Line = SheetRow & { chapter: string; title: string | null; picture: string | null };

/** What a line is filed under in its chapter; null when nobody has said what it is. */
function titleOf(i: SheetItem, type: string): string | null {
  if (isDrink(i)) return (i.drink_kind && DRINK[i.drink_kind]?.[1]) || null;
  if (i.category === "activity") return type === "wellness" ? TREATMENTS.find(([r]) => r.test(i.name))?.[1] ?? null : null;
  return (i.dish_type && FOOD[i.dish_type]) || null;
}

/** The same dish in several sizes becomes one line. Two that say different things about themselves stay apart. */
function lines(items: SheetItem[], breakfast: boolean, type: string): Line[] {
  const by = new Map<string, { i: SheetItem; label: string | null; base: string; note: string | null }[]>();
  for (const i of items) {
    const name = dishName(i.name);
    const [base, label] = sized(name);
    const chapter = chapterOf(i, breakfast);
    const key = `${chapter}|${compact(base) || fold(base)}`;
    by.set(key, [...(by.get(key) ?? []), { i, label, base, note: noteOf(i, base) }]);
  }
  const out: Line[] = [];
  for (const same of by.values()) {
    const notes = new Set(same.map((x) => x.note).filter(Boolean));
    const labels = new Set(same.map((x) => x.label));
    const together = same.length > 1 && notes.size <= 1 && labels.size === same.length;
    const line = (xs: typeof same, name: string, prices: SheetPrice[]): Line => {
      const { i } = xs[0];
      return {
        name,
        note: xs.map((x) => x.note).find(Boolean) ?? null,
        prices: prices.sort((a, b) => a.price - b.price),
        chapter: chapterOf(i, breakfast),
        title: titleOf(i, type),
        picture: xs.map((x) => x.i.image_url).find(Boolean) ?? null,
      };
    };
    if (together) out.push(line(same, same[0].base, same.map((x) => ({ label: x.label, price: Number(x.i.price_ghs) }))));
    else {
      const seen = new Set<string>();
      for (const x of same) {
        const once = `${x.label}|${x.i.price_ghs}|${x.note}`;
        if (seen.has(once)) continue; // the same line twice in the catalogue
        seen.add(once);
        const size = x.label && SIZE.test(x.label) ? x.label : null;
        out.push(line([x], x.label && !size ? dishName(x.i.name) : x.base, [{ label: size, price: Number(x.i.price_ghs) }]));
      }
    }
  }
  return out;
}

const cheapest = (r: SheetRow) => r.prices[0]?.price ?? 0;

/** One heading's rows, and the sizes to set over the figures when every row comes in the same two or three. */
function group(title: string | null, rows: SheetRow[]): SheetGroup {
  const sorted = [...rows].sort((a, b) => cheapest(a) - cheapest(b) || a.name.localeCompare(b.name));
  const labels = new Map<string, number>();
  let bare = false;
  for (const r of sorted) for (const p of r.prices) if (p.label) labels.set(p.label, Math.max(labels.get(p.label) ?? 0, p.price)); else bare = true;
  const sizes = [...labels].sort((a, b) => a[1] - b[1]).map(([l]) => l);
  return { title, rows: sorted, sizes: !bare && sorted.length > 2 && sizes.length > 0 && sizes.length < 4 && sizes.every((l) => l.length < 13 && SIZE.test(l)) ? sizes : [] };
}

const FEW = 9;

/** `called` is the chapter's own title, which no heading under it repeats. */
function groupsOf(rows: Line[], drinks: boolean, called: string): SheetGroup[] {
  if (rows.length < FEW) return [group(null, rows)];
  const by = new Map<string, Line[]>();
  for (const r of rows) if (r.title) by.set(r.title, [...(by.get(r.title) ?? []), r]);
  const kept = [...by].filter(([, list]) => list.length > (drinks ? 1 : 2));
  const inOne = new Set(kept.flatMap(([, list]) => list));
  const rest = rows.filter((r) => !inOne.has(r));
  if (!kept.length || (kept.length === 1 && !rest.length)) return [group(null, rows)];
  // What the chapter is named after comes first, or it would read as more of whatever stood above it.
  kept.sort((a, b) => Number(b[0] === called) - Number(a[0] === called) || (drinks ? DRINK_ORDER.indexOf(a[0]) - DRINK_ORDER.indexOf(b[0]) : b[1].length - a[1].length));
  const others = new Set(rest.map((r) => r.title));
  const last = others.size === 1 && rest[0].title ? rest[0].title : "More";
  return [...kept.map(([title, list]) => group(title === called ? null : title, list)), ...(rest.length ? [group(last, rest)] : [])];
}

/**
 * The menu, chapter by chapter. `type` is the venue's: a spa's prices are
 * treatments, and a place to do things opens with those.
 */
export function menuSheet(items: SheetItem[], type: string): Chapter[] {
  const priced = items.filter((i) => Number(i.price_ghs) > 0);
  const breakfast = priced.filter((i) => i.meal_time === "breakfast" && !isDrink(i) && i.category !== "activity").length > 2;
  const by = new Map<string, Line[]>();
  for (const l of lines(priced, breakfast, type)) by.set(l.chapter, [...(by.get(l.chapter) ?? []), l]);

  // A few drinks are one chapter; and one or two of a kind go in with the rest.
  const drinks = [...DRINK_CHAPTERS, "drinks"].flatMap((c) => by.get(c) ?? []);
  const oneList = drinks.length < 14;
  for (const c of DRINK_CHAPTERS) {
    const list = by.get(c);
    if (!list || !(oneList || list.length < 3)) continue;
    by.delete(c);
    by.set("drinks", [...(by.get("drinks") ?? []), ...list.map((l) => ({ ...l, chapter: "drinks" }))]);
  }
  const split = DRINK_CHAPTERS.some((c) => by.has(c));

  const first = ["activity", "outdoor", "wellness"].includes(type) ? "activity" : null;
  const order = first ? [first, ...ORDER.filter((c) => c !== first)] : ORDER;
  const chapters = order
    .filter((c) => by.get(c)?.length)
    .map((c): Chapter => {
      const rows = by.get(c)!;
      const baked = rows.filter((r) => r.title === "Cakes" || r.title === "Pastries").length * 2 > rows.length;
      const title =
        c === "activity" && type === "wellness" ? "Treatments" : c === "sweet" && baked ? "Cakes and pastries" : c === "drinks" && split ? "More drinks" : c === "beer" && !rows.some((r) => r.title === "Cider") ? "Beer" : TITLES[c];
      const pictures = rows.flatMap((r) => (r.picture ? [{ name: r.name, price: cheapest(r), url: r.picture }] : [])).slice(0, 12);
      return { id: c, title, pictures, groups: groupsOf(rows, isDrinkChapter(c), title) };
    });
  // One chapter on its own needs no name beyond what the page is.
  if (chapters.length === 1 && chapters[0].id === "more") chapters[0].title = "Prices";
  return chapters;
}

const isDrinkChapter = (c: string) => c === "drinks" || DRINK_CHAPTERS.includes(c);

/** How many lines there are, for deciding whether a box to look through them is worth having. */
export const linesOn = (chapters: Chapter[]) => chapters.reduce((n, c) => n + c.groups.reduce((m, g) => m + g.rows.length, 0), 0);
