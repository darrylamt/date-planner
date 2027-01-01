import type { SupabaseClient } from "@supabase/supabase-js";
import { isActivity } from "./eventKind";
import { filmsFrom, readShowings, stillToCome } from "./films";
import { homeScenes, type HomeScene } from "./homeScenes";
import { tidyName } from "./tidyName";

/**
 * What the app's Home shows: today's photo for each occasion, and under it
 * what is on, at the cinema, the week's featured places and a few things to do
 * (1 Jan 2027). One answer, so the phone asks once, and only what it prints.
 *
 * (home.ts is the website's front page.)
 */
export interface HomeCard {
  /** The event's id: a tap opens its page. */
  id: string;
  title: string;
  date: string;
  /** HH:MM, or null when nobody has recorded one. */
  time: string | null;
  /** 0 is free; null is not on file, and nothing is said. */
  price: number | null;
  place: string | null;
  /** Its own poster. */
  poster: string | null;
  /** The place's photo, for one that has no poster. */
  photo: string | null;
  /** Not a night that is there every week: those come after it. */
  once: boolean;
}
export interface HomeFilm {
  slug: string;
  title: string;
  poster: string | null;
  /** Date, time and cinema, soonest first. */
  at: [string, string, string][];
}
export interface HomeFeatured {
  id: string;
  venue: string;
  event: string | null;
  name: string;
  area: string | null;
  image: string | null;
  headline: string | null;
  /** Bought, and always said so. */
  paid: boolean;
  /** The last day it is featured, for a phone still holding last week's answer. */
  until: string;
}
export interface HomeDo {
  id: string;
  title: string;
  place: string | null;
  price: number | null;
  image: string;
}
export interface AppHome {
  /** The photo behind each occasion at the top; one without is drawn plain. */
  scenes: HomeScene[];
  on: HomeCard[];
  films: HomeFilm[];
  places: HomeFeatured[];
  todo: HomeDo[];
}

/** How far ahead Home looks: today and the seven days after it. */
const AHEAD = 7;
/** How many things to do it offers, a different handful each day. */
const DO = 6;

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export interface HomeRow {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  cost_ghs: number | null;
  category: string;
  source_url: string | null;
  image_url: string | null;
  is_activity: boolean | null;
  venue_id: string | null;
  venues: { name: string; image_url: string | null; is_active: boolean } | null;
}

/**
 * The nights, day by day. Something that happens once comes before a night
 * that is there every week (the owner's rule), and one with a picture before
 * one without. The same night listed twice at one place and time, as two
 * sites' names for it, is shown once, with the poster if either has one.
 */
export function nights(rows: HomeRow[], today: string): HomeCard[] {
  const dates = new Map<string, Set<string>>();
  for (const r of rows) {
    const k = key(r.title);
    dates.set(k, (dates.get(k) ?? new Set<string>()).add(r.event_date));
  }
  const once = (r: HomeRow) => (dates.get(key(r.title))?.size ?? 1) <= 2;
  const score = (r: HomeRow) => (once(r) ? 4 : 0) + (r.image_url ? 2 : r.venues?.image_url ? 1 : 0);
  const taken = new Set<string>();
  return rows
    .filter((r) => r.event_date >= today && r.event_date <= shift(today, AHEAD) && r.venues?.is_active !== false)
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || score(b) - score(a) || (a.start_time ?? "99").localeCompare(b.start_time ?? "99"))
    .filter((r) => {
      const here = r.venue_id && r.start_time ? `${r.event_date} ${r.start_time} ${r.venue_id}` : `${r.event_date} ${key(r.title)}`;
      return !taken.has(here) && taken.add(here);
    })
    .map((r) => ({
      id: r.id,
      title: tidyName(r.title),
      date: r.event_date,
      time: r.start_time ? r.start_time.slice(0, 5) : null,
      price: r.cost_ghs == null ? null : Number(r.cost_ghs),
      place: r.venues?.name ?? null,
      poster: r.image_url,
      photo: r.image_url ? null : (r.venues?.image_url ?? null),
      once: once(r),
    }));
}

/** A number that is the same all day for the same words, and another tomorrow. */
function dealt(words: string): number {
  let h = 2166136261;
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A handful of things to do, dealt again each day: one from each place, and a different kind each time while they last. */
export function toDo(rows: HomeRow[], today: string): HomeDo[] {
  const seen = new Set<string>();
  const all = rows
    .filter((r) => r.image_url && r.venues?.is_active !== false && r.event_date >= today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
    .filter((r) => !seen.has(`${r.venue_id}${key(r.title)}`) && seen.add(`${r.venue_id}${key(r.title)}`))
    .sort((a, b) => dealt(today + a.title) - dealt(today + b.title));
  const places = new Set<string | null>();
  const kinds = new Set<string>();
  const take = (r: HomeRow) => {
    places.add(r.venue_id);
    kinds.add(r.category);
    return true;
  };
  const first = all.filter((r) => !places.has(r.venue_id) && !kinds.has(r.category) && take(r));
  const then = all.filter((r) => !first.includes(r) && !places.has(r.venue_id) && take(r));
  return [...first, ...then].slice(0, DO).map((r) => ({
    id: r.id,
    title: tidyName(r.title),
    place: r.venues?.name ?? null,
    price: r.cost_ghs == null ? null : Number(r.cost_ghs),
    image: r.image_url!,
  }));
}

const ROW = "id, title, event_date, start_time, cost_ghs, category, source_url, image_url, is_activity, venue_id, venues(name, image_url, is_active)";

/**
 * All five, each on its own: one that cannot be read is left empty and the
 * rest still come, unless nothing could be, which is an error and is not kept.
 * `db` reads as the public does; `service` is for showtimes alone (0086).
 */
export async function appHome(db: SupabaseClient, service: SupabaseClient, today = new Date().toISOString().slice(0, 10)): Promise<AppHome> {
  const read = (from: string, to: string, activity: boolean) =>
    db
      .from("events")
      .select(ROW)
      .eq("is_active", true)
      .eq("is_activity", activity)
      .gte("event_date", from)
      .lte("event_date", to)
      .order("event_date")
      .order("start_time", { nullsFirst: false })
      .limit(1000)
      .then(({ data, error }) => {
        if (error) throw error;
        return (data ?? []) as unknown as HomeRow[];
      });
  const parts = await Promise.allSettled([
    // A fortnight either side as well, to tell a weekly night from one that happens once.
    read(shift(today, -14), shift(today, 21), false).then((rows) => nights(rows.filter((r) => !isActivity(r)), today)),
    read(today, shift(today, 2), true).then((rows) => toDo(rows, today)),
    readShowings(service, today, shift(today, AHEAD)).then((rows) => {
      const { films, cinemas } = filmsFrom(rows);
      const name = new Map(cinemas.map((c) => [c.id, c.name]));
      return films
        .map((f) => ({ slug: f.slug, title: f.title, poster: f.poster, at: stillToCome(f.showings).map((s): [string, string, string] => [s.date, s.time, name.get(s.cinema) ?? ""]) }))
        .filter((f) => f.at.length)
        .slice(0, 12);
    }),
    db
      .from("featured_venues")
      .select("id, venue_id, event_id, headline, is_paid, ends_on, venues(name, image_url, is_active, areas(name)), events(title, image_url, is_active)")
      .lte("starts_on", today)
      .gte("ends_on", today)
      .order("sort")
      .then(({ data, error }) => {
        if (error) throw error;
        type Row = { id: string; venue_id: string; event_id: string | null; headline: string | null; is_paid: boolean | null; ends_on: string; venues: { name: string; image_url: string | null; is_active: boolean; areas: { name: string } | null } | null; events: { title: string; image_url: string | null; is_active: boolean } | null };
        return ((data ?? []) as unknown as Row[]).flatMap((r): HomeFeatured[] => {
          // A place switched off since its week was booked is not shown.
          if (!r.venues || r.venues.is_active === false) return [];
          const ev = r.events && r.events.is_active !== false ? r.events : null;
          return [{ id: r.id, venue: r.venue_id, event: ev ? r.event_id : null, name: ev?.title ?? r.venues.name, area: r.venues.areas?.name ?? null, image: ev?.image_url ?? r.venues.image_url, headline: r.headline, paid: Boolean(r.is_paid), until: r.ends_on }];
        });
      }),
    homeScenes(db, today),
  ]);
  for (const p of parts) if (p.status === "rejected") console.error("a part of the app's Home could not be read", p.reason);
  if (parts.every((p) => p.status === "rejected")) throw new Error("nothing on the app's Home could be read");
  const [on, todo, films, places, scenes] = parts;
  return {
    scenes: scenes.status === "fulfilled" ? scenes.value : [],
    on: on.status === "fulfilled" ? on.value : [],
    films: films.status === "fulfilled" ? films.value : [],
    places: places.status === "fulfilled" ? places.value : [],
    todo: todo.status === "fulfilled" ? todo.value : [],
  };
}
