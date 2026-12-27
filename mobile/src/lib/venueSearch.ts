import type { VenueListing } from "./data";
import type { Facts } from "./venueFacts";
import { dishesOf } from "./dishes";
import { fold } from "./fold";
import { VENUE_KIND } from "./venueKinds";

/*
 * The search box on the Venues list (27 Dec 2026). Name, neighbourhood, kitchen and feel, and what is on the menu,
 * because those are the things people type: "Honeysuckle", "Osu", "korean", "rooftop", "jollof".
 *
 * It found only what was typed letter for letter, in the first four. One search in five found nothing, and among those
 * were "takiradi", "noveau", "canvas" for Kanvas, and "ice cream".
 */

/** What people call these when they do not use our word for them. */
const ALSO: Record<string, string> = {
  dessert: "sweets",
  lounge: "cocktails drinks",
  cafe: "coffee",
  wellness: "massage",
  japanese: "sushi",
  ghanaian: "local",
  local: "ghanaian",
  family_friendly: "kids children",
  La: "labadi",
};
/** Said around what is wanted: "restaurants in osu", "a place for coffee". Counted only where a place is called that: The Mix, À La Lune. */
const LITTLE = new Set("a an and at best food for good in me my near nice of on or place places some spot spots the to where with".split(" "));

export interface VenueIndex {
  places: Searchable[];
  /** Every word any of them answers to, for telling what a misspelling was meant to be. */
  words: string[];
}
interface Searchable {
  v: VenueListing;
  name: string;
  /** Its name, where it is, what kind it is, its kitchens and its feel: a space before each word. */
  known: string;
  menu: string;
  about: string;
}
export interface Found {
  venues: VenueListing[];
  /** Nothing is called that, and these are near it. */
  close: boolean;
  /** Not by name or kind or place: it is on their menus. */
  menu: boolean;
}

const words = (s: string) => fold(s).replace(/icecream/g, "ice cream").split(/[^a-z0-9+]+/).filter(Boolean);
const line = (s: string | undefined) => (s ? ` ${words(s).join(" ")}` : "");

/** Made once for the list, not for every letter typed. */
export function searchable(venues: VenueListing[], facts: Facts | null): VenueIndex {
  const places = venues.map((v): Searchable => {
    const served = facts?.menu[v.id];
    const kinds = [v.type, ...v.cuisines.map((x) => x.toLowerCase()), ...v.vibe_tags, v.area ?? ""].map((k) => ALSO[k]);
    return {
      v,
      name: line(v.name),
      known: line([v.name, v.area, v.city, VENUE_KIND[v.type], ...v.cuisines, ...v.vibe_tags, ...kinds].filter(Boolean).join(" ")),
      menu: line(served && [served, ...dishesOf(served).map((d) => d.called ?? "")].join(" ")),
      about: line(facts?.about[v.id]),
    };
  });
  const all = new Set<string>();
  for (const p of places) for (const w of `${p.known}${p.menu}${p.about}`.split(" ")) if (w.length >= 4) all.add(w);
  return { places, words: [...all] };
}

/** Whether two words are within so many slips of each other: a letter wrong, missing or over. */
function within(a: string, b: string, slips: number): boolean {
  if (Math.abs(a.length - b.length) > slips) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...next) > slips) return false;
    row = next;
  }
  return row[b.length] <= slips;
}

/** One of them: "burgers" is a burger, "curries" are a curry, "bars" a bar. */
const one = (w: string) =>
  w.length > 5 && w.endsWith("ies") ? w.slice(0, -3) : /(ch|sh|x)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w;

/** One or two letters have to begin a word, or "ho" is in every shop. */
const begins = (text: string, w: string) => text.includes(` ${w}`);
const inside = (text: string, w: string) => (w.length <= 2 ? begins(text, w) : text.includes(w));
/** What is served has to begin with it, and a short word be all of it: "tea" is in "steak", and "spa" begins "spaghetti". */
const among = (text: string, w: string) => (w.length <= 3 ? `${text} `.includes(` ${w} `) || `${text} `.includes(` ${w}s `) : begins(text, w));
const answers = (p: Searchable, w: string) => inside(p.known, w) || among(p.menu, w) || among(p.about, w);

/**
 * What the words find, best match first and otherwise in the order the list was in: called that; that kind of place, or
 * there; known for it or serving it. Every word has to be true of it somewhere: "sushi osu".
 *
 * Nothing at all, and it looks again: for a slip of the finger, then for the few places called some of it.
 */
export function findVenues({ places, words: vocabulary }: VenueIndex, typed: string): Found {
  const asked = words(typed);
  if (!asked.length) return { venues: places.map((p) => p.v), close: false, menu: false };

  const ranked = (hits: Searchable[], from: string[]): Found => {
    const ws = from.map(one);
    const phrases = [from, ws].map((x) => ` ${x.join(" ")}`);
    // The whole word before the start of another: "bar" is Bar Naas, then Barita's.
    const ways: ((p: Searchable) => boolean)[] = [
      (p) => phrases.some((x) => `${p.name} `.includes(`${x} `)),
      (p) => phrases.some((x) => p.name.startsWith(x)),
      (p) => phrases.some((x) => p.name.includes(x)),
      (p) => ws.every((w) => begins(p.name, w)),
      (p) => ws.every((w) => begins(p.known, w)),
      (p) => ws.every((w) => begins(p.known, w) || among(p.menu, w) || among(p.about, w)),
      // In the middle of a word: the game in Tsigame Falls.
      () => true,
    ];
    const by: Searchable[][] = ways.map(() => []);
    for (const p of hits) by[ways.findIndex((is) => is(p))].push(p);
    const served = by[5].length === hits.length && hits.every((p) => ws.every((w) => begins(p.known, w) || among(p.menu, w)));
    return { venues: by.flat().map((p) => p.v), close: false, menu: served };
  };
  const every = (ws: string[]) => (ws.length ? places.filter((p) => ws.every((w) => answers(p, one(w)))) : []);

  const meant = asked.filter((w) => !LITTLE.has(w));
  const named = places.some((p) => asked.every((w) => inside(p.name, one(w))));
  for (const ws of named ? [asked, meant] : [meant, asked]) {
    const hits = every(ws);
    if (hits.length) return ranked(hits, ws);
  }
  // "skybar" for Sky Bar.
  const run = asked.join("");
  const joined = run.length >= 4 ? places.filter((p) => p.name.replace(/ /g, "").includes(run)) : [];
  if (joined.length) return ranked(joined, [run]);

  // A slip of the finger: the words we know that are that near to it, and whatever answers to those.
  const near = new Map(meant.map((w) => [w, w.length < 5 ? [] : vocabulary.filter((x) => within(w, x, w.length >= 8 ? 2 : 1) || within(one(w), x, 1))]));
  const slipped = meant.length ? places.filter((p) => meant.every((w) => answers(p, one(w)) || near.get(w)!.some((x) => answers(p, x)))) : [];
  if (slipped.length) return { venues: slipped.map((p) => p.v), close: true, menu: false };

  // "bella afrikana beach": a few places are called some of that.
  const score = (p: Searchable) => meant.filter((w) => w.length >= 4 && p.name.includes(` ${one(w)}`)).length;
  const most = meant.length > 1 ? Math.max(0, ...places.map(score)) : 0;
  const partly = most ? places.filter((p) => score(p) === most) : [];
  return partly.length && partly.length <= 8 ? { venues: partly.map((p) => p.v), close: true, menu: false } : { venues: [], close: false, menu: false };
}
