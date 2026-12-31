import { compact } from "../fold";
import type { ChatCard, ChatList, ChatListRow } from "../types";

/*
 * Everything on for the days somebody asked about, as a list the app draws
 * (owner, 31 Dec 2026). Asked for the events up to 3 January, Durobot named
 * four of 35 in a paragraph, and five more when asked for more.
 *
 * The search builds the list and it travels beside the words, as a plan does
 * (planFrom). The model is never asked to copy it out, so nothing is left off
 * or mistyped, and its own reply can be one line.
 */

/** Rows of a kind the app is sent at most. The fullest month so far, January 2027, is 65 events. */
const MAX_ROWS = 200;

/** By day, then by when it starts. One with no time on file comes last on its day. */
const byDay = (a: ChatListRow, b: ChatListRow) =>
  a.date.localeCompare(b.date) || (a.start ?? "99").localeCompare(b.start ?? "99") || a.title.localeCompare(b.title);

const keyOf = (r: ChatListRow) => `${r.id ?? `${compact(r.title)}@${r.venue_id ?? ""}`}|${r.date}`;
/** One thing, however many days it is on: what a count counts. */
const thingOf = (r: ChatListRow) => `${compact(r.title)}@${compact(r.where)}`;
const things = (rows: ChatListRow[]) => new Set(rows.map(thingOf)).size;

/**
 * Without the nights listed twice under two names: "ZimaWorld" beside "Zima
 * World: The Launch Party", at one place on one day at one time. The one with
 * its own poster stays, or else the fuller name. Names that only resemble
 * each other are left alone, and so are two sittings at different times.
 */
export function withoutDoubles<T extends { title: string; venue_id: string | null; event_date: string; start_time: string | null; image_url?: string | null }>(rows: T[]): T[] {
  const nights = new Map<string, T[]>();
  for (const r of rows) if (r.venue_id) nights.set(`${r.venue_id}|${r.event_date}`, [...(nights.get(`${r.venue_id}|${r.event_date}`) ?? []), r]);
  const out = new Set<T>();
  for (const night of nights.values()) {
    for (const a of night) {
      for (const b of night) {
        if (a === b || out.has(a) || out.has(b)) continue;
        const [short, long] = [compact(a.title), compact(b.title)];
        if (short.length < 6 || short === long || !long.includes(short)) continue;
        if (a.start_time && b.start_time && a.start_time !== b.start_time) continue;
        out.add(a.image_url && !b.image_url ? b : a);
      }
    }
  }
  return out.size ? rows.filter((r) => !out.has(r)) : rows;
}

/** The list as it is sent: in order, counted, and no longer than a phone can take. */
export function makeList(from: string, to: string, open: boolean, events: ChatListRow[], activities: ChatListRow[]): ChatList {
  return {
    from,
    to,
    open,
    counts: { events: things(events), activities: things(activities) },
    events: [...events].sort(byDay).slice(0, MAX_ROWS),
    activities: [...activities].sort(byDay).slice(0, MAX_ROWS),
  };
}

/**
 * One list out of a message's searches. When any of them was made to show
 * what is on, those are the answer, and one made on the way to a suggestion
 * is not added to them.
 */
export function joinLists(lists: ChatList[]): ChatList | null {
  const asked = lists.filter((l) => l.open);
  const from = asked.length ? asked : lists;
  const all = (kind: "events" | "activities") => [...new Map(from.flatMap((l) => l[kind]).map((r) => [keyOf(r), r])).values()];
  const events = all("events");
  const activities = all("activities");
  if (!events.length && !activities.length) return null;
  const days = from.flatMap((l) => [l.from, l.to]).sort();
  return makeList(days[0], days[days.length - 1], asked.length > 0, events, activities);
}

/** Whether the list holds anything these cards do not already show. */
export function holdsMore(list: ChatList, cards: ChatCard[]): boolean {
  const shown = new Set(cards.map((c) => compact(c.title)));
  return [...list.events, ...list.activities].some((r) => !shown.has(compact(r.title)));
}

/** The start of the list as cards, for an app from before it could draw one. */
export function listCards(list: ChatList, most: number): ChatCard[] {
  const seen = new Set<string>();
  return [...list.events.map((r) => ({ r, activity: false })), ...list.activities.map((r) => ({ r, activity: true }))]
    .filter(({ r }) => !seen.has(thingOf(r)) && Boolean(seen.add(thingOf(r))))
    .slice(0, most)
    .map(({ r, activity }) => ({
      kind: "event",
      title: r.title,
      subtitle: [r.where, [r.note ?? dayLabel(r.date), r.start ? clock(r.start) : null].filter(Boolean).join(", ")].filter(Boolean).join(" · "),
      detail: r.price == null ? null : r.price === 0 ? "Free entry" : `GHS ${Math.round(r.price)} per person`,
      image_url: r.image,
      venue_id: r.venue_id ?? null,
      event_id: r.id,
      ...(activity ? { activity: true } : {}),
      lat: null,
      lng: null,
      date: r.date,
      start: r.start,
      link: null,
    }));
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Fri 30 Oct": the weekday is what people plan by, and the model miscounts it. */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${SHORT_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "19:30" as "7:30pm". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h)) return hhmm;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}
