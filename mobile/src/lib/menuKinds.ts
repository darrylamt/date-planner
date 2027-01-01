import { fold } from "./fold";
import { treatmentMatches } from "./planConstants";
import type { MenuItem } from "./types";

/*
 * A menu by what people look for (owner, 1 Jan 2027: "i like this menu
 * style"): Pizza, Grill, Salads, and not "Mains" for a hundred and twenty
 * dishes. Each dish has carried a label of what it is since 0096; a kind here
 * is one of those labels or a few that belong together.
 */

/** What is eaten, the kind with the most of it first. */
const FOOD: Record<string, string[]> = {
  Pizza: ["pizza"],
  Pasta: ["pasta"],
  Burgers: ["burger"],
  Grill: ["grill", "steak"],
  Seafood: ["seafood_plate", "sushi"],
  Wraps: ["wrap_shawarma", "sandwich"],
  "Small plates": ["finger_food", "wings", "soup"],
  Salads: ["salad"],
  "Rice & noodles": ["rice_dish", "noodles"],
  "Banku & fufu": ["swallow"],
  Stews: ["stew_curry"],
  Breakfast: ["breakfast_plate", "eggs", "pancakes_waffles"],
  Mains: ["fried_plate", "other"],
  "To share": ["platter"],
};
/** What comes after it, or beside it, in this order. */
const AFTER: Record<string, string[]> = {
  Desserts: ["cake", "ice_cream", "dessert_other", "pastry"],
  Sides: ["side_starch", "vegetables", "bread"],
  "For kids": ["kids_meal"],
};
/** What is drunk, the kind with the most of it first. */
const DRINK: Record<string, string[]> = {
  Cocktails: ["cocktail"],
  Mocktails: ["mocktail"],
  Wine: ["red_wine", "white_wine", "rose_wine", "sparkling_wine", "champagne"],
  Beer: ["local_beer", "imported_beer", "craft_beer", "cider", "palm_wine"],
  Spirits: ["whisky", "vodka", "gin", "rum", "tequila", "brandy_cognac", "liqueur", "shot"],
  "Coffee & tea": ["coffee", "iced_coffee", "hot_tea", "iced_tea", "hot_chocolate"],
  "Soft drinks": ["soda", "malt", "energy_drink", "fresh_juice", "bottled_juice", "smoothie", "milkshake", "still_water", "sparkling_water", "local_drink"],
};

/** A spa's list is by what is done, which only its names say. */
const TREATMENTS = ["Massage", "Facials", "Nails", "Treatments"];
const treatment = (name: string) => (treatmentMatches("massage", name) ? "Massage" : treatmentMatches("facial", name) ? "Facials" : treatmentMatches("nails", name) ? "Nails" : "Treatments");

const kindWith = (label: string | null | undefined, ...sets: Record<string, string[]>[]) => {
  for (const set of sets) for (const name in set) if (label && set[name].includes(label)) return name;
  return null;
};

/** What a dish with no label of its own is, by the part of the menu it is in. */
const BY_PART: Record<string, string> = { starter: "Small plates", dessert: "Desserts", other: "Extras" };

function kindOf(m: MenuItem, spa: boolean): string {
  if (/\b(shisha|hookah)\b/i.test(m.name)) return "Shisha";
  if (m.category === "activity") return spa ? treatment(m.name) : "Things to do";
  if (m.dish_role === "addon" || /^extra /i.test(m.name)) return "Extras";
  if (/\(kids\)|^kids /i.test(m.name) || m.dish_tags?.includes("kids")) return "For kids";
  if (m.category === "drink") return kindWith(m.drink_kind ?? m.dish_type, DRINK) ?? "Soft drinks";
  return kindWith(m.dish_type, FOOD, AFTER) ?? BY_PART[m.category] ?? "Mains";
}

export interface Kind {
  name: string;
  /** Cheapest first. */
  items: MenuItem[];
  /** What the cheapest that is not free costs; 0 when all of it is free. */
  from: number;
}

const cost = (m: MenuItem) => Number(m.price_ghs) || 0;
export const byPrice = (a: MenuItem, b: MenuItem) => cost(a) - cost(b) || a.name.localeCompare(b.name);

/** The whole menu in its kinds: what there is to do first where that is what people go for, then food, what follows it, drinks, and the extras last. */
export function kindsOf(menu: MenuItem[], type: string): Kind[] {
  const spa = type === "wellness";
  const by = new Map<string, MenuItem[]>();
  for (const m of menu) {
    const name = kindOf(m, spa);
    const list = by.get(name);
    if (list) list.push(m);
    else by.set(name, [m]);
  }
  const some = (names: string[], most: boolean): Kind[] => {
    const out = names.flatMap((name) => {
      const items = by.get(name);
      if (!items) return [];
      items.sort(byPrice);
      return [{ name, items, from: cost(items.find((m) => cost(m) > 0) ?? items[0]) }];
    });
    return most ? out.sort((a, b) => b.items.length - a.items.length) : out;
  };
  // Three restaurants sell a quad bike or a games room as well. Nobody opens their menu for it.
  const doing = some([...TREATMENTS, "Things to do"], false);
  const first = spa || type === "activity" || type === "outdoor";
  return [
    ...(first ? doing : []),
    ...some(Object.keys(FOOD), true),
    ...some(Object.keys(AFTER), false),
    ...some(Object.keys(DRINK), true),
    ...(first ? [] : doing),
    ...some(["Shisha", "Extras"], false),
  ];
}

/** The words of it, with "Mocktails" and "Mocktail" the same one. */
const wordsIn = (s: string) => (fold(s).match(/[a-z0-9]+/g) ?? []).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
/** Words that tell nobody anything on their own. */
const EMPTY = ["single", "dish", "item", "menu", "add", "on", "extra"];

/** What a dish's note adds to its name, and to the kind it is listed under. Null when that is nothing: "Classic Vanilla, Milkshake" is under the Classic Vanilla Milkshake, and "Single shot" under every Gin (Shot). */
export function noteOf(m: MenuItem, kind = ""): string | null {
  const note = (m.notes ?? "").replace(/\s*[|]\s*|\s+\/\s+/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "");
  if (!note) return null;
  const said = new Set([...wordsIn(m.name), ...wordsIn(kind), ...EMPTY]);
  return wordsIn(note).some((w) => !said.has(w)) ? note : null;
}

/** "GRILLED CHICKEN (HALF)" as a menu is read and not shouted. A name with any small letter in it is left as it was written. */
export function calmName(name: string): string {
  const t = name.trim().replace(/\s+/g, " ");
  if (t !== t.toUpperCase() || !/[A-Z]{3}/.test(t)) return t;
  const words = t.toLowerCase().split(" ");
  return words
    .map((w, i) => {
      if (i && i < words.length - 1 && SMALL.has(w)) return w;
      return w.replace(/[a-zà-ÿ]+/g, (run: string, at: number) => (INITIALS.has(run) ? run.toUpperCase() : !at || "(/&-.".includes(w[at - 1]) ? run.charAt(0).toUpperCase() + run.slice(1) : run));
    })
    .join(" ");
}
/** Which are letters and not a word, and which are not worth a capital in the middle of a name. */
const INITIALS = new Set(["bbq", "blt", "vsop", "vs", "xo", "jw", "bmw", "vip", "ipa", "usa", "uk"]);
const SMALL = new Set(["of", "di", "al", "de", "du", "la", "le", "or", "and", "with", "in", "on", "to", "the", "a", "e"]);
