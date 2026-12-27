import { useCallback, useEffect, useState } from "react";
import { time12 } from "./format";

/*
 * What's on at the cinema (owner, 26 Dec 2026: "like venues and events, give
 * movies also a page to tap into"). From the server (/api/films), because
 * showtimes are not readable straight from the database.
 */

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export interface FilmShowing {
  /** The showing's own id: a plan is built round it. */
  id: string;
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM, Accra time. */
  time: string;
  /** Which cinema (Cinema.id). */
  cinema: string;
}

export interface Film {
  slug: string;
  title: string;
  poster: string | null;
  mins: number | null;
  genres: string[];
  language: string | null;
  release: string | null;
  /** Its page on Silverbird's site, where seats are booked. */
  url: string | null;
  /** Soonest first. */
  showings: FilmShowing[];
  /** Wikipedia's opening lines, where it has a page that is certainly this film. Credited wherever shown. */
  about: { text: string; url: string } | null;
}

export interface Cinema {
  id: string;
  /** "Accra Mall". */
  name: string;
  venue_id: string | null;
  area_id: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
  maps_url: string | null;
  phone: string | null;
  /** How long before a film to start an outing round it, with a proper meal first. */
  lead_mins: number;
}

export interface FilmsOn {
  /** Our own estimate for a ticket and snacks. Silverbird has the exact price. */
  price_ghs: number;
  cinemas: Cinema[];
  films: Film[];
}

/** They change once a day, so one read serves a visit. */
const KEEP_MS = 10 * 60_000;
let kept: { at: number; on: FilmsOn } | null = null;
let asking: Promise<FilmsOn> | null = null;

async function read(): Promise<FilmsOn> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${BASE}/api/films`, { signal: controller.signal });
    if (!res.ok) throw new Error(`films: ${res.status}`);
    const on = (await res.json()) as FilmsOn;
    if (!Array.isArray(on?.films) || !Array.isArray(on?.cinemas)) throw new Error("films: not a list");
    kept = { at: Date.now(), on };
    return on;
  } finally {
    clearTimeout(timer);
  }
}

/** Accra keeps GMT all year, so UTC is the cinema's clock wherever the phone is. */
const accraNow = () => new Date().toISOString();
export const accraToday = () => accraNow().slice(0, 10);

/** Without the showings that have begun since it was read. */
function ahead(on: FilmsOn): FilmsOn {
  const now = accraNow();
  const today = now.slice(0, 10);
  const clock = now.slice(11, 16);
  return {
    ...on,
    films: on.films
      .map((f) => ({ ...f, showings: f.showings.filter((s) => s.date > today || (s.date === today && s.time > clock)) }))
      .filter((f) => f.showings.length),
  };
}

/** Every film with a showing still to come. Throws when it cannot be read and nothing is kept. */
export async function fetchFilms(): Promise<FilmsOn> {
  if (kept && Date.now() - kept.at < KEEP_MS) return ahead(kept.on);
  asking ??= read().finally(() => {
    asking = null;
  });
  try {
    return ahead(await asking);
  } catch (e) {
    // What was on an hour ago is still nearly right, and better than nothing.
    if (kept) return ahead(kept.on);
    throw e;
  }
}

/** The films, for a screen: null until they arrive, and whether they could not be had. */
export function useFilms(wanted = true): { on: FilmsOn | null; failed: boolean; retry: () => void } {
  const [on, setOn] = useState<FilmsOn | null>(() => (wanted && kept ? ahead(kept.on) : null));
  const [failed, setFailed] = useState(false);
  const [go, setGo] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setFailed(false);
    fetchFilms()
      .then((x) => live && setOn(x))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [wanted, go]);
  const retry = useCallback(() => setGo((n) => n + 1), []);
  // Wanted only after the screen opened (a plan's draft): from memory at once, while the read above settles.
  return { on: on ?? (wanted && kept ? ahead(kept.on) : null), failed, retry };
}

/** The film a saved plan's stop or a showtimes link is for: its page on Silverbird's site ends in its name. */
export function filmSlugOf(url: string | null | undefined): string | null {
  return url?.match(/silverbirdcinemas\.com\/movie\/([a-z0-9-]{1,120})/i)?.[1]?.toLowerCase() ?? null;
}

/** "2h 30m". */
export function runtime(mins: number | null): string | null {
  if (!mins) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h ? `${h}h` : null, m ? `${m}m` : null].filter(Boolean).join(" ");
}

const dayAfter = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** "Today", "Tomorrow", or "Mon 28 Dec". */
export function dayName(iso: string): string {
  const today = accraToday();
  if (iso === today) return "Today";
  if (iso === dayAfter(today)) return "Tomorrow";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}

/** "7:00 PM" to "7 PM", for a row of times. */
export const shortTime = (t: string) => time12(t).replace(":00", "");

const minsOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clockOf = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/**
 * How long an outing has to be to hold the film, from a given start: up to
 * it, the film and its trailers; and when there is no time to eat first, the
 * ride and a meal after it.
 */
export function hoursRound(film: Pick<Film, "mins">, s: FilmShowing, start: string): number {
  const before = Math.max(0, minsOf(s.time) - minsOf(start));
  const total = before + (film.mins ?? 120) + 20 + (before >= 60 ? 0 : 15 + 80);
  return Math.min(12, Math.max(2, Math.ceil(total / 60)));
}

/**
 * An outing round one showing: when it starts, and how long it is.
 *
 * With a proper meal before the film when that meal falls at a mealtime, and
 * the film first otherwise, with the meal after it: nobody eats dinner at
 * half past three for a five o'clock film. The server puts the stops in the
 * same order (planner.ts, FilmShape). On the day itself it never starts
 * before now.
 */
export function outingRound(film: Pick<Film, "mins">, s: FilmShowing, leadMins = 90): { start: string; hours: number } {
  const at = minsOf(s.time);
  const NOON_MEAL = [11 * 60, 14 * 60 + 45] as const;
  const EVENING = 17 * 60;
  let from = at - leadMins;
  // Close enough to dinner time: dinner, a little shorter, at five.
  if (from > NOON_MEAL[1] && from < EVENING && at - EVENING >= leadMins - 15) from = EVENING;
  const now = accraNow();
  const soonest = s.date === now.slice(0, 10) ? Math.ceil((minsOf(now.slice(11, 16)) + 10) / 15) * 15 : 0;
  const mealFirst = from >= soonest && ((from >= NOON_MEAL[0] && from <= NOON_MEAL[1]) || from >= EVENING);
  const start = clockOf(mealFirst ? from : at);
  return { start, hours: hoursRound(film, s, start) };
}

/** The film, the showing and the cinema a plan is being built round, once the films are read. */
export function pickedFilm(on: FilmsOn | null, slug: string | undefined, id: string | undefined): { film: Film | null; showing: FilmShowing | null; cinema: Cinema | null } {
  const film = on?.films.find((f) => f.slug === slug) ?? null;
  const showing = film?.showings.find((s) => s.id === id) ?? null;
  return { film, showing, cinema: on?.cinemas.find((x) => x.id === showing?.cinema) ?? null };
}

/** The showing most people would want: the first in the evening with time to get there, else the last of that day. */
export function likelyShowing(film: Film): FilmShowing | null {
  const now = accraNow();
  const today = now.slice(0, 10);
  const soon = minsOf(now.slice(11, 16)) + 75;
  const can = film.showings.filter((s) => s.date > today || minsOf(s.time) >= soon);
  const list = can.length ? can : film.showings;
  if (!list.length) return null;
  const day = list.filter((s) => s.date === list[0].date);
  return day.find((s) => s.time >= "17:00") ?? day[day.length - 1];
}
