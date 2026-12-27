/**
 * How the admin writes an event's day and kind. The day is built by hand
 * because a browser and the server don't always agree on "Sat 2 Jan" or
 * "Sat, 2 Jan", and React complains when they differ.
 */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-01-02" as "Sat 2 Jan". */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export const timeLabel = (t: string | null | undefined) => t?.slice(0, 5) ?? null;
export const ticketLabel = (ghs: number | null | undefined) => (ghs == null ? null : Number(ghs) === 0 ? "Free" : `GHS\u00a0${Number(ghs).toLocaleString("en-GB")}`);

/** The ticketing sites listings are read from (0118). */
export const TICKET_SITES: Record<string, string> = { aya: "Aya Tickets", passa: "passa" };

/** The kinds events are filed under. Which one it is decides how long a plan stays, and whether it has to be there for the start (eventNight.ts). */
export const EVENT_KINDS: { id: string; label: string }[] = [
  { id: "nightlife", label: "Party or club night" },
  { id: "live_music", label: "Live music" },
  { id: "music", label: "Concert or DJ set" },
  { id: "festival", label: "Festival" },
  { id: "arts", label: "Art and theatre" },
  { id: "comedy", label: "Comedy" },
  { id: "film_night", label: "Film night" },
  { id: "food", label: "Food and drink" },
  { id: "sip_and_paint", label: "Sip and paint" },
  { id: "workshop", label: "Workshop or class" },
  { id: "sports", label: "Sport" },
  { id: "run_club", label: "Run club" },
  { id: "wellness", label: "Yoga and wellness" },
  { id: "outdoor", label: "Outdoors" },
  { id: "tours", label: "Tour" },
  { id: "history", label: "History and culture" },
  { id: "gaming", label: "Games" },
  { id: "other", label: "Something else" },
];

/** The list, with whatever this event is filed under already, even if it is no longer offered. */
export function kindsWith(current: string): { id: string; label: string }[] {
  if (!current || EVENT_KINDS.some((k) => k.id === current)) return EVENT_KINDS;
  return [...EVENT_KINDS, { id: current, label: current.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) }];
}

/** What the poster reader and the planners' own form call a kind, in the words used here. */
const SAME_AS: Record<string, string> = { party: "nightlife", karaoke: "nightlife", brunch_party: "nightlife", art_show: "arts" };
export const kindFromPoster = (kind: string) => (EVENT_KINDS.some((k) => k.id === kind) ? kind : SAME_AS[kind] ?? "other");
