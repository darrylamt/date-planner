"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Counts } from "./adminNavModel";
import type { PaletteVenue } from "./CommandPalette";

/**
 * What the admin's frame knows, kept in the browser rather than read again
 * for every page (27 Dec 2026).
 *
 * The badges used to be counted by the server on every full load, holding
 * each page open until they arrived: 1.9 MB of venues read to draw a dozen
 * numbers. Now the last numbers show at once and are checked quietly behind
 * the page: when the admin opens, when the tab is come back to, and after a
 * change is saved.
 */

/** Tells AdminActivity this request is nobody's click: no bar, no spinner. */
export const QUIET = { "x-adm-quiet": "1" };

// ── The badges ──────────────────────────────────────────────────────────

const KEPT = "adm.counts.v1";
/** Not asked again sooner than this, however much is saved in the meantime. */
const AT_MOST_EVERY = 45_000;

let counts: Counts | null = null;
let askedAt = 0;
let asking = false;
let later: ReturnType<typeof setTimeout> | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());

function watch(w: () => void) {
  if (counts === null) {
    try {
      counts = JSON.parse(localStorage.getItem(KEPT) ?? "null");
    } catch {
      /* private mode: no kept numbers */
    }
  }
  watchers.add(w);
  return () => watchers.delete(w);
}

/** The badges' numbers, or null before the first ones have ever arrived. */
export const useCounts = () =>
  useSyncExternalStore(
    watch,
    () => counts,
    () => null
  );

/**
 * Asks for the numbers again. `changed` after something was saved, so the
 * server counts afresh rather than handing back its last minute's answer.
 */
export function refreshCounts(changed = false) {
  const wait = askedAt + AT_MOST_EVERY - Date.now();
  if (asking || (askedAt && wait > 0)) {
    // One more look once the wait is over, and only if something changed.
    if (changed && !later) later = setTimeout(() => ((later = null), refreshCounts(true)), Math.max(wait, 1000));
    return;
  }
  asking = true;
  askedAt = Date.now();
  fetch(`/api/admin/counts${changed ? "?fresh=1" : ""}`, { headers: QUIET })
    .then((r) => (r.ok ? r.json() : null))
    .then((next: Counts | null) => {
      if (!next) return;
      counts = next;
      try {
        localStorage.setItem(KEPT, JSON.stringify(next));
      } catch {
        /* private mode */
      }
      tell();
    })
    .catch(() => {
      /* No connection: the last numbers stay. */
    })
    .finally(() => (asking = false));
}

/** On signing out: the next person on this browser may not be the same one. */
export function forgetCounts() {
  counts = null;
  askedAt = 0;
  names = null;
  try {
    localStorage.removeItem(KEPT);
  } catch {
    /* private mode */
  }
}

// ── Venue names, for the search and for choosing a venue ────────────────

let names: Promise<PaletteVenue[]> | null = null;

/** Every venue's name, asked for once, when the search or a venue box is first opened. */
export function venueNames(): Promise<PaletteVenue[]> {
  names ??= fetch("/api/admin/venue-names", { headers: QUIET })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("not allowed"))))
    .catch(() => {
      names = null;
      return [];
    });
  return names;
}

/** One just added from Google, so every other box finds it too. */
export function addVenueName(v: PaletteVenue) {
  names = venueNames().then((all) => (all.some((x) => x.id === v.id) ? all : [...all, v]));
}

// ── Where the last click is going ───────────────────────────────────────

let going: string | null = null;
const goers = new Set<() => void>();

/** The page a click is on its way to, so the tab can light up before it arrives. */
export const useGoing = () =>
  useSyncExternalStore(
    (w) => (goers.add(w), () => goers.delete(w)),
    () => going,
    () => null
  );

export function setGoing(path: string | null) {
  // The page being left, filter and all, for the way back to it.
  if (path && typeof window !== "undefined") left.set(window.location.pathname, window.location.pathname + window.location.search);
  if (going === path) return;
  going = path;
  goers.forEach((w) => w());
}

const left = new Map<string, string>();
/** A list as it was left, with whatever it was filtered by. */
export const cameFrom = (path: string) => left.get(path) ?? path;

// ── Something typed and not saved ───────────────────────────────────────

let unsaved = 0;
/** Asks before a link throws away what was typed. True to go ahead. */
export const mayLeave = () => !unsaved || window.confirm("Leave without saving your changes?");

/** Marks a form as holding changes nobody has saved, for as long as it does. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    unsaved += 1;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => {
      unsaved -= 1;
      window.removeEventListener("beforeunload", ask);
    };
  }, [dirty]);
}
