import type { VenueListing } from "./data";
import type { EventDetail } from "./events";
import type { Cinema, Film, FilmShowing } from "./films";
import { dayName } from "./films";
import { inOrder, plain, type Facet } from "./filters";
import { DISHES, dishesOf } from "./dishes";
import { priceOf, type Facts } from "./venueFacts";

/*
 * What each list can be narrowed by (27 Dec 2026). Only what we hold for nearly everything it is asked of, or say so:
 * four places in ten have a price, and the sheet says how many. (Never by price_band: it is "mid" on nearly every row
 * because that is what the import wrote.)
 */

/* ── venues ── */

/*
 * Kinds as people browse them, which is not quite how they are stored: "things to do" is both activity and outdoor,
 * because nobody looking for something to do cares which column it sits in.
 */
const KIND: Record<string, string> = { restaurant: "Restaurants", lounge: "Bars", cafe: "Cafés", dessert: "Dessert", activity: "Things to do", outdoor: "Things to do", wellness: "Spas" };
const KINDS = ["Restaurants", "Bars", "Cafés", "Dessert", "Things to do", "Spas"];
const MOOD: Record<string, string> = { family_friendly: "Good for families", foodie: "For the food", beach: "By the beach", dancing: "For dancing" };
const cuisine = (x: string) => (x.toLowerCase() === "local" ? "ghanaian" : x.toLowerCase());

const SPEND = ["free", "100", "200", "350", "over"];
const SPEND_LABEL: Record<string, string> = { free: "Free", "100": "Up to GHS 100", "200": "GHS 101 to 200", "350": "GHS 201 to 350", over: "Over GHS 350" };
const spend = (n: number) => (n === 0 ? "free" : n <= 100 ? "100" : n <= 200 ? "200" : n <= 350 ? "350" : "over");

const DISH = new Map(DISHES.map((d) => [d.id, d.label]));

export function venueFacets(facts: Facts | null): Facet<VenueListing>[] {
  const prices = facts?.prices;
  const served = new Map(Object.entries(facts?.menu ?? {}).map(([id, said]) => [id, dishesOf(said).map((d) => d.id)]));
  return [
    { key: "kind", title: "Kind", single: true, fixed: KINDS, of: (v) => (KIND[v.type] ? [KIND[v.type]] : []), label: (id) => id },
    {
      key: "price",
      title: "Price a person",
      order: inOrder(SPEND),
      of: (v) => (prices?.[v.id] ? [spend(priceOf(prices[v.id]))] : []),
      label: (id) => SPEND_LABEL[id],
      note: (vs) => `We have prices for ${vs.filter((v) => prices?.[v.id]).length} of these ${vs.length}.`,
    },
    {
      key: "dish",
      title: "On the menu",
      of: (v) => served.get(v.id) ?? [],
      label: (id) => DISH.get(id) ?? plain(id),
      note: (vs) => `We know what is served at ${vs.filter((v) => served.get(v.id)?.length).length} of these ${vs.length}.`,
    },
    { key: "cuisine", title: "Cuisine", of: (v) => v.cuisines.map(cuisine), label: plain },
    { key: "mood", title: "Mood", of: (v) => v.vibe_tags, label: (id) => MOOD[id] ?? plain(id) },
    // Last, because the row has a button of its own for where.
    { key: "town", title: "Town", single: true, clears: ["area"], of: (v) => (v.city ? [v.city] : []), label: (id) => id },
    { key: "area", title: "Area", find: "Find an area", of: (v) => (v.area ? [v.area] : []), label: (id) => id },
  ];
}

/* ── events and things to do ── */

/** The catalogue's kinds of event, as the filter names them. */
const EVENT_KIND: Record<string, string> = {
  music: "Music",
  live_music: "Live music",
  festival: "Festivals",
  art_show: "Art shows",
  food: "Food and drink",
  outdoor: "Outdoors",
  workshop: "Workshops",
  gaming: "Games",
};
export const eventKind = (k: string) => EVENT_KIND[k] ?? plain(k);

const PRICES = ["free", "100", "300", "over"];
const PRICE: Record<string, string> = { free: "Free", "100": "Up to GHS 100", "300": "GHS 101 to 300", over: "Over GHS 300" };
/** None when we do not know the price: "free" would be a guess, and so would the rest. */
const costOf = (ghs: number | null) => {
  if (ghs == null) return [];
  const n = Number(ghs);
  return [n === 0 ? "free" : n <= 100 ? "100" : n <= 300 ? "300" : "over"];
};

const PARTS = ["morning", "afternoon", "evening"];
const PART: Record<string, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening, from 5 PM" };
const partOf = (time: string | null) => (time ? [time < "12" ? "morning" : time < "17" ? "afternoon" : "evening"] : []);

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const WHEN = ["today", "tomorrow", "weekend", "week"];
const WHEN_LABEL: Record<string, string> = { today: "Today", tomorrow: "Tomorrow", weekend: "This weekend", week: "Next 7 days" };

export function eventFacets(now = new Date()): Facet<EventDetail>[] {
  const today = iso(now);
  const plus = (n: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  // This weekend: Friday to Sunday, the one under way or the next.
  const fri = now.getDay() === 6 ? -1 : now.getDay() === 0 ? -2 : 5 - now.getDay();
  const weekend = new Set([plus(fri), plus(fri + 1), plus(fri + 2)]);
  const tomorrow = plus(1);
  const week = plus(6);
  const when = (e: EventDetail) => [
    ...(e.event_date === today ? ["today"] : []),
    ...(e.event_date === tomorrow ? ["tomorrow"] : []),
    ...(weekend.has(e.event_date) ? ["weekend"] : []),
    ...(e.event_date >= today && e.event_date <= week ? ["week"] : []),
  ];
  return [
    { key: "when", title: "When", single: true, fixed: WHEN, of: when, label: (id) => WHEN_LABEL[id] },
    // "Other" is where the ones we could not place are kept, and is not something anybody is looking for.
    { key: "kind", title: "Kind", of: (e) => (e.category === "other" ? [] : [e.category]), label: eventKind },
    { key: "price", title: "Price a person", of: (e) => costOf(e.cost_ghs), label: (id) => PRICE[id], order: inOrder(PRICES) },
    { key: "part", title: "Time of day", of: (e) => partOf(e.start_time), label: (id) => PART[id], order: inOrder(PARTS) },
    { key: "area", title: "Area", find: "Find an area", of: (e) => (e.venue?.area ? [e.venue.area] : []), label: (id) => id },
  ];
}

/** A class on eleven days is one thing to do, not eleven. */
export const activityKey = (e: EventDetail) => `${e.title.trim().toLowerCase()}|${e.venue?.id ?? ""}`;

/* ── films ── */

/** One showing of one film: what the day, the cinema and the time are true of. */
export interface FilmAt {
  film: Film;
  at: FilmShowing;
}
export const filmKey = (x: FilmAt) => x.film.slug;

export const filmFacets = (cinemas: Cinema[]): Facet<FilmAt>[] => [
  { key: "day", title: "Day", single: true, of: (x) => [x.at.date], label: dayName, order: (a, b) => a.localeCompare(b) },
  { key: "cinema", title: "Cinema", single: true, of: (x) => [x.at.cinema], label: (id) => cinemas.find((c) => c.id === id)?.name ?? id },
  { key: "part", title: "Time of day", of: (x) => partOf(x.at.time), label: (id) => PART[id], order: inOrder(PARTS) },
  { key: "genre", title: "Genre", of: (x) => x.film.genres, label: (id) => id },
  { key: "language", title: "Language", of: (x) => (x.film.language ? [x.film.language] : []), label: (id) => id },
];
