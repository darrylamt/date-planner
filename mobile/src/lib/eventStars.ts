import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { Linking } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { accraToday, fetchFilms } from "./films";
import { notice } from "./pop";
import { pushPermission, registerForPush } from "./push";
import { remindersFor, type StartsAt } from "./starTimes";
import { supabase } from "./supabase";
import { useAuth } from "./useAuth";

/*
 * Starred events and films (owner, 2 Jan 2027: "allow starring events to get
 * reminders"). A star is on one date of an event or an activity, or on one
 * showing of a film, since that is what somebody is reminded of. They are the
 * account's own rows (0124), free, and not among the ten a free account has
 * for places. The reminders come from the server (api/cron/starred), at the
 * times starTimes.ts has for both of them.
 */

/** One date, or one showing. */
export interface Starrable extends StartsAt {
  kind: "event" | "showing";
  id: string;
}

/** Before 0124 has been run there is nowhere to keep one, and nothing offers it. */
const MISSING = /PGRST205|42P01/;
/** Once it has been there, it is offered from the first moment of the next visit. */
const THERE_KEY = "duro.event-stars.v1";
/** Somebody who has notifications off is told how to turn them on once, and after that only that they are off. */
const TOLD_KEY = "duro.event-stars.told-off.v1";

/* ── which are starred, the same on every screen that shows one ────────── */

interface Stars {
  /** Null until it is known. */
  there: boolean | null;
  ids: ReadonlySet<string>;
}
let stars: Stars = { there: null, ids: new Set() };
let whose: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const now = () => stars;
function put(next: Partial<Stars>) {
  stars = { ...stars, ...next };
  listeners.forEach((l) => l());
}
function mark(id: string, on: boolean) {
  const ids = new Set(stars.ids);
  if (on) ids.add(id);
  else ids.delete(id);
  put({ ids });
}
/** What was changed here, and when it was kept: null while it is on its way. A read that began before then has not seen it. */
const changed = new Map<string, { on: boolean; kept: number | null }>();
/** The last thing being kept for each, so that one put on and taken straight off again ends up off. */
const turns = new Map<string, Promise<unknown>>();
void AsyncStorage.getItem(THERE_KEY)
  .then((v) => v && stars.there === null && put({ there: true }))
  .catch(() => undefined);

async function read(uid: string | null): Promise<void> {
  const began = Date.now();
  const rows = supabase.from("event_stars").select("event_id, showing_id");
  const { data, error } = await (uid ? rows.eq("user_id", uid).limit(1000) : rows.limit(1));
  if (uid !== whose) return;
  if (error && MISSING.test(error.code)) return put({ there: false, ids: new Set() });
  // Somebody not signed in is refused, which says that it is there. Anything else is a read that failed: as it was.
  if (error && error.code !== "42501") return;
  const ids = new Set(uid ? ((data ?? []) as { event_id: string | null; showing_id: string | null }[]).map((r) => r.event_id ?? r.showing_id).filter((x): x is string => Boolean(x)) : []);
  // Somebody who signs in to star something is read and written for at the same moment.
  for (const [id, c] of changed) {
    if (c.kept !== null && c.kept < began) changed.delete(id);
    else if (c.on) ids.add(id);
    else ids.delete(id);
  }
  put({ there: true, ids });
  void AsyncStorage.setItem(THERE_KEY, "1").catch(() => undefined);
}

export function useEventStars(): Stars {
  const { session, loading } = useAuth();
  const uid = session?.user.id ?? null;
  useEffect(() => {
    if (loading) return;
    if (whose !== uid) {
      whose = uid;
      changed.clear();
      if (stars.ids.size) put({ ids: new Set() });
    }
    void read(uid).catch(() => undefined);
  }, [uid, loading]);
  return useSyncExternalStore(subscribe, now, now);
}

/** Lit, or put out, straight away, and put back if it could not be kept. */
async function write(what: Starrable, on: boolean, uid: string): Promise<boolean> {
  const mine: { on: boolean; kept: number | null } = { on, kept: null };
  changed.set(what.id, mine);
  mark(what.id, on);
  const column = what.kind === "event" ? "event_id" : "showing_id";
  const turn = Promise.resolve(turns.get(what.id))
    .then(async () => {
      const { error } = on ? await supabase.from("event_stars").insert({ user_id: uid, [column]: what.id }) : await supabase.from("event_stars").delete().eq("user_id", uid).eq(column, what.id);
      // Starring twice is already starred.
      return !error || error.code === "23505";
    })
    .catch(() => false);
  turns.set(what.id, turn);
  const ok = await turn;
  // Changed again since: that one says how it looks.
  if (changed.get(what.id) !== mine) return ok;
  turns.delete(what.id);
  if (ok) mine.kept = Date.now();
  else {
    changed.delete(what.id);
    mark(what.id, !on);
  }
  return ok;
}

/* ── starring one, and what is said of it ─────────────────────────────── */

/** What will come, as the job that sends it will decide. */
function saysWhen(what: Starrable): string | null {
  const will = remindersFor(what, Date.now());
  if (!will.eve && !will.day) return null;
  if (!will.day) return "We'll remind you the evening before.";
  if (!will.eve) return what.date === accraToday() ? "We'll remind you before it starts." : "We'll remind you tomorrow, before it starts.";
  return Number(what.time!.slice(0, 2)) < 11 ? "We'll remind you the evening before, and that morning." : "We'll remind you the evening before, and a few hours before it starts.";
}

/**
 * What to say once one is starred. iOS asks about notifications once in the
 * life of the app, so it is asked when there is a reminder to be had, and
 * nothing is promised to a phone that will not be told.
 */
async function afterStarring(what: Starrable): Promise<string> {
  const kept = "Starred. It's in Plans.";
  const says = saysWhen(what);
  if (!says) return kept;
  if ((await pushPermission())?.granted) {
    // Its address is sent again behind this, in case the phone has a new one.
    void registerForPush();
    return says;
  }
  const push = await registerForPush();
  if (push === "granted") return says;
  if (push !== "denied") return kept;
  if (!(await AsyncStorage.getItem(TOLD_KEY).catch(() => "1"))) {
    void AsyncStorage.setItem(TOLD_KEY, "1").catch(() => undefined);
    notice("Starred, without a reminder", "Turn on notifications for Duro! and we'll remind you before it starts.", [
      { text: "Not now", style: "cancel" },
      { text: "Open Settings", onPress: () => void Linking.openSettings() },
    ]);
  }
  return "Starred. Notifications are off, so there is no reminder.";
}

/** Starring from a page: `say` shows a line at its foot. Somebody not signed in is taken to, and it is starred once they are. */
export function useStarring(say: (words: string) => void): { /** Whether to offer it. */ there: boolean; ids: ReadonlySet<string>; toggle: (what: Starrable) => void } {
  const { there, ids } = useEventStars();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const waiting = useRef<Starrable | null>(null);
  const tell = useRef(say);
  tell.current = say;

  const change = useCallback(async (what: Starrable, on: boolean, who: string) => {
    void Haptics.selectionAsync();
    if (!(await write(what, on, who))) return void notice("That didn't save", "Check your connection and try again.");
    tell.current(on ? await afterStarring(what) : "Star removed. No reminder.");
  }, []);

  useEffect(() => {
    const what = waiting.current;
    if (!uid || !what) return;
    waiting.current = null;
    void change(what, true, uid);
  }, [uid, change]);

  const toggle = useCallback(
    (what: Starrable) => {
      if (uid) return void change(what, !stars.ids.has(what.id), uid);
      waiting.current = what;
      router.push("/login");
    },
    [uid, change]
  );
  return { there: there === true, ids, toggle };
}

/** Taken off from the list under Plans. */
export const unstar = async (what: Starrable): Promise<boolean> => (whose ? write(what, false, whose) : false);

/* ── what is coming up of what they starred ───────────────────────────── */

export interface ComingUp extends Starrable {
  title: string;
  where: string | null;
  picture: string | null;
  url: string;
}

type Row = {
  event_id: string | null;
  showing_id: string | null;
  events: { id: string; title: string; event_date: string; start_time: string | null; image_url: string | null; is_active: boolean; venues: { name: string; image_url: string | null; areas: { name: string } | null } | null } | null;
};

/** Soonest first. What is over, or called off, is not among them. Null when it could not be read. */
export async function starredComing(): Promise<ComingUp[] | null> {
  const uid = (await supabase.auth.getSession()).data.session?.user.id;
  if (!uid || stars.there === false) return [];
  const { data, error } = await supabase
    .from("event_stars")
    .select("event_id, showing_id, events(id, title, event_date, start_time, image_url, is_active, venues(name, image_url, areas(name)))")
    .eq("user_id", uid)
    .limit(1000);
  if (error) return MISSING.test(error.code) ? [] : null;
  const rows = (data ?? []) as unknown as Row[];
  const today = accraToday();
  const out: ComingUp[] = [];
  for (const { events: e } of rows) {
    if (!e?.is_active || e.event_date < today) continue;
    out.push({ kind: "event", id: e.id, date: e.event_date, time: e.start_time?.slice(0, 5) ?? null, title: e.title, where: e.venues ? [e.venues.name, e.venues.areas?.name].filter(Boolean).join(", ") : null, picture: e.image_url ?? e.venues?.image_url ?? null, url: `/event/${e.id}` });
  }
  // Showtimes are not readable from the database, so a film is looked up in what is on.
  const showings = new Set(rows.map((r) => r.showing_id).filter(Boolean));
  if (showings.size) {
    const on = await fetchFilms().catch(() => null);
    for (const f of on?.films ?? []) {
      for (const s of f.showings) {
        if (!showings.has(s.id)) continue;
        const at = on!.cinemas.find((c) => c.id === s.cinema)?.name;
        out.push({ kind: "showing", id: s.id, date: s.date, time: s.time, title: f.title, where: at ? `Silverbird, ${at}` : "Silverbird", picture: f.poster, url: `/film/${f.slug}?showing=${s.id}` });
      }
    }
  }
  return out.sort((a, b) => `${a.date} ${a.time ?? "99"}`.localeCompare(`${b.date} ${b.time ?? "99"}`));
}
