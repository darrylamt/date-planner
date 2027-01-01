import { useCallback, useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dayOf, dayWord, clock } from "./homePlan";
import type { PlanInputs } from "./types";

/*
 * What Home shows besides the plan: the day's photo for each occasion, what is
 * on, films, featured places and things to do. One answer from the website
 * (src/lib/appHome.ts, api/home), the same for everybody.
 *
 * The last answer is kept on the phone and read as the app starts, so Home is
 * painted at once with what it knew, and then brought up to date.
 */
export interface HomeScene {
  for: PlanInputs["occasion"];
  image: string;
  venue: string;
  name: string;
}
export interface HomeCard {
  id: string;
  title: string;
  date: string;
  time: string | null;
  price: number | null;
  place: string | null;
  poster: string | null;
  photo: string | null;
  once: boolean;
}
export interface HomeFilm {
  slug: string;
  title: string;
  poster: string | null;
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
  paid: boolean;
  until: string;
}
export interface HomeDo {
  id: string;
  title: string;
  place: string | null;
  price: number | null;
  image: string;
}
export interface HomeFeed {
  scenes: HomeScene[];
  on: HomeCard[];
  films: HomeFilm[];
  places: HomeFeatured[];
  todo: HomeDo[];
}

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const KEY = "duro.home.v1";
/** How old an answer may be before coming back to Home asks for another. */
const FRESH_FOR = 10 * 60_000;
const WAIT = 15_000;
/** Nothing to show and no answer: tried again a few times by itself, so a slow start is not an empty Home until they leave it. */
const AGAIN = [4_000, 15_000, 45_000];
let tries = 0;

interface State {
  feed: HomeFeed | null;
  /** Nothing is held and nothing could be had: say less, rather than draw empty boxes. */
  failed: boolean;
}
let state: State = { feed: null, failed: false };
let readAt = 0;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((heard) => heard());
};

const list = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const shaped = (x: Partial<HomeFeed> | null | undefined): HomeFeed => ({
  scenes: list<HomeScene>(x?.scenes),
  on: list<HomeCard>(x?.on),
  films: list<HomeFilm>(x?.films),
  places: list<HomeFeatured>(x?.places),
  todo: list<HomeDo>(x?.todo),
});

/** Done once what was kept from last time has been read: Home waits for it, a few thousandths of a second, rather than paint twice. */
export const homeKept: Promise<void> = AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!raw || state.feed) return;
    const kept = JSON.parse(raw) as { at: number; feed: HomeFeed };
    readAt = Number(kept.at) || 0;
    set({ feed: shaped(kept.feed), failed: false });
  })
  .catch(() => undefined);

async function ask(): Promise<void> {
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), WAIT);
  try {
    const res = await fetch(`${BASE}/api/home`, { signal: stop.signal });
    if (!res.ok) throw new Error(String(res.status));
    const feed = shaped((await res.json()) as Partial<HomeFeed>);
    // The photos are chosen for the day; a day they could not be read, the last ones will do.
    if (!feed.scenes.length && state.feed) feed.scenes = state.feed.scenes;
    readAt = Date.now();
    tries = 0;
    set({ feed, failed: false });
    void AsyncStorage.setItem(KEY, JSON.stringify({ at: readAt, feed })).catch(() => undefined);
  } catch {
    if (state.feed) return;
    set({ feed: null, failed: true });
    const wait = AGAIN[tries++];
    if (wait) setTimeout(() => void refreshHome(), wait);
  } finally {
    clearTimeout(late);
  }
}

/** Asks again when what is held is old enough, and never twice at once. */
export function refreshHome(): Promise<void> {
  if (!BASE) return Promise.resolve();
  asking ??= homeKept
    .then(() => (Math.abs(Date.now() - readAt) < FRESH_FOR ? undefined : ask()))
    .finally(() => {
      asking = null;
    });
  return asking;
}

export function useHomeFeed(): State {
  const now = useSyncExternalStore(
    useCallback((heard: () => void) => {
      listeners.add(heard);
      return () => void listeners.delete(heard);
    }, []),
    () => state,
    () => state
  );
  useFocusEffect(
    useCallback(() => {
      void refreshHome();
    }, [])
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void refreshHome();
    });
    return () => sub.remove();
  }, []);
  return now;
}

/** Where a picture of ours is, in full. */
export const fromSite = (path: string): string => (path.startsWith("/") ? `${BASE}${path}` : path);

/* ── what is on, for now ──────────────────────────────────────────────── */

const minsOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Three hours after it began, a night is not worth setting off for. */
const TOO_LATE = 180;
const ENOUGH = 3;
const MOST = 12;

/**
 * Today's, once there are a few left, and otherwise the next ones coming, each
 * then saying its day. Nothing at all when nothing is.
 */
export function onNow(on: HomeCard[], now: Date = new Date()): { title: string; cards: (HomeCard & { tab: string | null })[] } | null {
  const today = dayOf(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const left = on.filter((c) => c.date > today || (c.date === today && (!c.time || minsOf(c.time) > mins - TOO_LATE)));
  const todays = left.filter((c) => c.date === today);
  if (todays.length >= ENOUGH) {
    const night = mins >= 17 * 60 || todays.every((c) => !c.time || c.time >= "17:00");
    return { title: night ? "On tonight" : "On today", cards: todays.slice(0, MOST).map((c) => ({ ...c, tab: c.time ? clock(c.time) : null })) };
  }
  if (!left.length) return null;
  return {
    title: "Coming up",
    cards: left.slice(0, MOST).map((c) => ({ ...c, tab: `${dayWord(c.date, c.time, now)}${c.time ? `, ${clock(c.time)}` : ""}` })),
  };
}

/** The films with a showing still to come, by the clock where the cinemas are. */
export function filmsNow(films: HomeFilm[], now: string): HomeFilm[] {
  return films.filter((f) => f.at.some(([date, time]) => `${date} ${time}` >= now));
}
