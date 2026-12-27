import { useCallback, useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";
import { fetchGroups, type GroupPlan, type ListedRoom } from "./rooms";

/*
 * The groups somebody is in, held once for Home, the "send to a group"
 * sheets and the group screens.
 *
 * Until groups are open to everybody, most people are told they are not
 * (`open` false) and never see a word about them; that answer is kept for a
 * little while, so opening Home does not ask it every time. What was last
 * known is kept on the phone, so the list is there before the network is.
 */
export interface Groups {
  /** Whether this app shows groups at all. */
  open: boolean;
  plan: GroupPlan | null;
  rooms: ListedRoom[];
  /** False until something is known, from the phone or the server. */
  loaded: boolean;
}

const KEY = "duro.groups.v1";
/**
 * How long a "not open to you" is believed. Ten minutes, because it can stop being true at any moment: a plan is
 * given by hand, or a link is opened on another phone. It was six hours, and the owner, given a plan just after
 * opening the app, could not find Groups for the rest of the morning (27 Dec 2026).
 */
const CLOSED_FOR = 10 * 60_000;
/** Without an account the only news there can be is groups opening to everybody. */
const NOBODY_FOR = 6 * 3_600_000;
const FRESH_FOR = 10_000;
const NONE: Groups = { open: false, plan: null, rooms: [], loaded: false };
/** Whose list it is while nobody is signed in: an empty one, that says only whether groups are open. */
const NOBODY = "nobody";

let state: Groups = NONE;
/** Whose list `state` is, and when it was read. */
let whose: string | null = null;
let readAt = 0;
let reading: Promise<Groups> | null = null;
const listeners = new Set<() => void>();
/** When the newest message each group has shown on this phone was said. */
const seen = new Map<string, number>();

const read = () => state;
const subscribe = (heard: () => void) => {
  listeners.add(heard);
  return () => void listeners.delete(heard);
};
function set(next: Groups) {
  state = next;
  listeners.forEach((heard) => heard());
}

/** A list read before this phone's own reading was saved would still count it as unread. */
const lessRead = (rooms: ListedRoom[]) => rooms.map((r) => (r.unread && Date.parse(r.at) <= (seen.get(r.id) ?? 0) ? { ...r, unread: 0 } : r));

/** Everything in this group up to `at` has been on this screen. */
export function noteSeen(id: string, at: string) {
  const when = Date.parse(at);
  if (when <= (seen.get(id) ?? 0)) return;
  seen.set(id, when);
  if (state.rooms.some((r) => r.id === id && r.unread)) set({ ...state, rooms: lessRead(state.rooms) });
}

async function account(): Promise<string | null> {
  const user = (await supabase.auth.getSession().catch(() => null))?.data.session?.user;
  return user && !user.is_anonymous ? user.id : null;
}

/** Read the list again. Without `force`, only when what is held is old enough to be worth it. */
export async function refreshGroups({ force = false }: { force?: boolean } = {}): Promise<Groups> {
  if (reading) {
    const now = await reading;
    if (!force) return now;
  }
  reading ??= (async () => {
    const me = (await account()) ?? NOBODY;
    if (whose !== me) {
      whose = me;
      readAt = 0;
      set(NONE);
      const kept = await AsyncStorage.getItem(KEY).catch(() => null);
      try {
        const k = kept ? (JSON.parse(kept) as { me: string; at: number; open: boolean; plan: GroupPlan | null; rooms: ListedRoom[] }) : null;
        if (k?.me === me && Array.isArray(k.rooms)) {
          // A list with somebody's groups in it is shown at once and read again; the rest is believed for a while.
          readAt = k.open && me !== NOBODY ? 0 : k.at;
          set({ open: k.open, plan: k.plan, rooms: k.rooms, loaded: true });
        }
      } catch {
        // Not something this version wrote: read it afresh.
      }
    }
    if (!force && state.loaded && Date.now() - readAt < (me === NOBODY ? NOBODY_FOR : state.open ? FRESH_FOR : CLOSED_FOR)) return state;
    const r = await fetchGroups();
    // Out of reach: what was known stands.
    if (!r.ok || whose !== me) return state;
    readAt = Date.now();
    set({ open: r.open, plan: r.plan, rooms: lessRead(r.rooms), loaded: true });
    void AsyncStorage.setItem(KEY, JSON.stringify({ me, at: readAt, open: r.open, plan: r.plan, rooms: r.rooms })).catch(() => undefined);
    return state;
  })().finally(() => {
    reading = null;
  });
  return reading;
}

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    whose = null;
    seen.clear();
    set({ ...NONE, loaded: true });
    void AsyncStorage.removeItem(KEY).catch(() => undefined);
  }
  // Read afresh for whoever it is now, once this callback is done: asking for the session inside it would wait on itself.
  if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(() => void refreshGroups(), 0);
});

/** The list, read again when the app comes back to the front. */
export function useGroups(): Groups & { refresh: (force?: boolean) => Promise<Groups> } {
  useEffect(() => {
    void refreshGroups();
    const sub = AppState.addEventListener("change", (s) => s === "active" && void refreshGroups());
    return () => sub.remove();
  }, []);
  const groups = useSyncExternalStore(subscribe, read, read);
  const refresh = useCallback((force = false) => refreshGroups({ force }), []);
  return { ...groups, refresh };
}

/** Groups somebody can write in now, for "send to a group". */
export const canWriteIn = (r: ListedRoom) => !r.archived && r.paid;
