import { supabase } from "./supabase";
import { isActivity } from "./eventKind";
import { accraToday, dayName } from "./films";
import { fold } from "./fold";
import { time12 } from "./format";
import { withoutBranch } from "./nameFit";
import { clockSays } from "./stopFacts";
import type { Audience } from "./types";

/** An event as its page and the events list show it: the night, and where it is. */
export interface EventDetail {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  cost_ghs: number | null;
  category: string;
  description: string | null;
  image_url: string | null;
  booking_url: string | null;
  source_url: string | null;
  contact_phone: string | null;
  organiser_name: string | null;
  reservation_required: boolean;
  /** Ladies' nights, mostly. */
  audience?: Audience | null;
  vibe_tags?: string[] | null;
  /** An activity (a class, a session) rather than an event: 0122, else the guess (eventKind.ts). */
  activity: boolean;
  venue: { id: string; name: string; image_url: string | null; google_maps_url: string | null; area_id: string | null; area: string | null; city: string | null } | null;
}

/*
 * Every column, so is_activity (0122) arrives once it exists without a query
 * that fails before it does.
 */
const COLUMNS = "*, venues(id, name, image_url, google_maps_url, area_id, areas(name, city))";

type Row = Omit<EventDetail, "venue" | "activity"> & {
  is_activity?: boolean | null;
  venues: { id: string; name: string; image_url: string | null; google_maps_url: string | null; area_id: string | null; areas: { name: string; city: string | null } | null } | null;
};

/** Every one read on this visit, so that its page opens on it at once. */
const seen = new Map<string, EventDetail>();
export const eventSeen = (id: string): EventDetail | null => seen.get(id) ?? null;
/** The What's on list has been read, so the days of everything in the next four weeks are known. */
let listed = false;

function shape(r: Row): EventDetail {
  const { venues: v, is_activity, ...rest } = r;
  const e: EventDetail = {
    ...rest,
    activity: isActivity({ ...rest, is_activity }),
    description: rest.description ?? null,
    reservation_required: Boolean(rest.reservation_required),
    venue: v ? { id: v.id, name: v.name, image_url: v.image_url, google_maps_url: v.google_maps_url, area_id: v.area_id, area: v.areas?.name ?? null, city: v.areas?.city ?? null } : null,
  };
  seen.set(e.id, e);
  return e;
}

/** Null when it is not on, or never was. Throws when it could not be read, which is a different thing to be told. */
export async function fetchEvent(id: string): Promise<EventDetail | null> {
  const { data, error } = await supabase.from("events").select(COLUMNS).eq("id", id).eq("is_active", true).maybeSingle();
  // An address with no such id in it is not a failed read.
  if (error && error.code !== "22P02") throw new Error(error.message);
  return data ? shape(data as unknown as Row) : null;
}

/** One date of something that is on several, and only what can differ between them. */
export type EventDate = Pick<EventDetail, "id" | "event_date" | "start_time" | "cost_ghs" | "booking_url" | "source_url" | "reservation_required">;

/** The same from what has been read already, for a page to open on. Null when that is not known. */
export function datesSeen(e: EventDetail): EventDate[] | null {
  if (!listed) return null;
  const today = accraToday();
  return [...seen.values()].filter((x) => x.title === e.title && x.venue?.id === e.venue?.id && x.event_date >= today).sort((a, b) => `${a.event_date} ${a.start_time ?? ""}`.localeCompare(`${b.event_date} ${b.start_time ?? ""}`));
}

/** Every date from today that the same thing is on at the same place, this one among them. */
export async function datesOf(e: EventDetail): Promise<EventDate[]> {
  const rows = supabase.from("events").select("id, event_date, start_time, cost_ghs, booking_url, source_url, reservation_required").eq("is_active", true).eq("title", e.title).gte("event_date", accraToday());
  const { data, error } = await (e.venue ? rows.eq("venue_id", e.venue.id) : rows.is("venue_id", null)).order("event_date").order("start_time").limit(60);
  if (error) return [];
  // Listed twice for the same hour is one.
  const once = new Map<string, EventDate>();
  for (const d of (data ?? []) as EventDate[]) {
    const key = `${d.event_date} ${d.start_time ?? ""}`;
    if (!once.has(key) || d.id === e.id) once.set(key, d);
  }
  return [...once.values()];
}

/** The same thing on another of its dates, known from now on as if it had been read. */
export function sameOn(e: EventDetail, d: EventDate): EventDetail {
  const there = { ...e, ...d };
  seen.set(d.id, there);
  return there;
}

/** As much of one as a small card shows. */
export interface EventCard {
  id: string;
  title: string;
  date: string;
  time: string | null;
  price: number | null;
  place: string | null;
  picture: string | null;
}

type Near = Pick<EventDetail, "id" | "title" | "event_date" | "start_time" | "cost_ghs" | "image_url"> & { venues: { name: string; image_url: string | null } | null };

/** What else of its kind is on that day, and after it, soonest first and each once. */
export async function alsoOn(e: Pick<EventDetail, "title" | "event_date" | "activity">): Promise<EventCard[]> {
  const today = accraToday();
  const from = e.event_date > today ? e.event_date : today;
  let near: Near[];
  // The What's on list has the next four weeks of them, so there is nothing to ask for.
  if (listed && Date.parse(from) - Date.parse(today) < 21 * 864e5) {
    near = [...seen.values()]
      .filter((x) => x.activity === e.activity && x.title !== e.title && x.event_date >= from)
      .sort((a, b) => `${a.event_date} ${a.start_time ?? "99"}`.localeCompare(`${b.event_date} ${b.start_time ?? "99"}`))
      .map((x) => ({ ...x, venues: x.venue }));
  } else {
    const { data, error } = await supabase
      .from("events")
      .select("id, title, event_date, start_time, cost_ghs, image_url, venues(name, image_url)")
      .eq("is_active", true)
      .eq("is_activity", e.activity)
      .neq("title", e.title)
      .gte("event_date", from)
      .order("event_date")
      .order("start_time", { nullsFirst: false })
      .limit(40);
    if (error) return [];
    near = (data ?? []) as unknown as Near[];
  }
  const once = new Map<string, EventCard>();
  for (const r of near) {
    if (!once.has(r.title)) once.set(r.title, { id: r.id, title: r.title, date: r.event_date, time: r.start_time, price: r.cost_ghs, place: r.venues?.name ?? null, picture: r.image_url ?? r.venues?.image_url ?? null });
  }
  return [...once.values()];
}

/** Everything on from today for the next few weeks, soonest first. */
export async function fetchUpcomingEvents(days = 28): Promise<EventDetail[]> {
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const until = new Date(today.getTime() + days * 864e5);
  const { data, error } = await supabase
    .from("events")
    .select(COLUMNS)
    .eq("is_active", true)
    .gte("event_date", iso(today))
    .lte("event_date", iso(until))
    .order("event_date")
    .order("start_time", { nullsFirst: false })
    .limit(1000);
  if (error) return [];
  listed = true;
  return ((data ?? []) as unknown as Row[]).map(shape);
}

/** Where to book or get tickets, named for where it goes: Gaderin's own listing keeps its link. */
export function bookingOf(e: Pick<EventDetail, "booking_url" | "source_url">): { url: string; label: string } | null {
  const url = e.booking_url || e.source_url;
  if (!url) return null;
  return { url, label: /gaderin/i.test(url) ? "Book on Gaderin" : /ayatickets\.com/i.test(url) ? "Get tickets on Aya" : /passa\.live/i.test(url) ? "Get tickets on passa" : "Get tickets" };
}

/** "8 pm", "10:30 am": as it is written on its page. */
export const hourSays = (t: string) => clockSays(time12(t.slice(0, 5))).replace(":00", "");

/** "Beergarden, Osu": a place as an event's page says it, with its area once. */
export function whereSays(v: EventDetail["venue"]): string | null {
  if (!v) return null;
  const name = withoutBranch(v.name, v.area).split(/\s+[-–|]\s+/)[0];
  return v.area && !fold(name).includes(fold(v.area)) ? `${name}, ${v.area}` : name;
}

/** "Tonight", "Tomorrow", "Sat 9 Jan". */
export function daySays(date: string, time: string | null): string {
  const day = dayName(date);
  return day === "Today" && time && Number(time.slice(0, 2)) >= 17 ? "Tonight" : day;
}

/**
 * What an organiser wrote, ended where a sentence ends: the listings we read
 * it from are cut at four hundred letters, often in the middle of a word.
 */
export function wholeSentences(text: string): string {
  const said = text.trim();
  // Finished already, by a full stop or by a picture of a drink.
  if (said.length < 380 || /[.!?…)"'”’\u2600-\u27BF\uFE0F\uDC00-\uDFFF]$/.test(said)) return said;
  const end = Math.max(...[". ", "! ", "? ", ".\n", "!\n", "?\n", "… "].map((s) => said.lastIndexOf(s)));
  // Nothing ends in the first half of it: up to the last whole word, and said to go on.
  return end > said.length * 0.45 ? said.slice(0, end + 1) : `${said.replace(/[\s,;:–—-]+\S*$/, "")}…`;
}

/** "7:00 PM", or null when no time is on file. */
export function eventTime(t: string | null): string | null {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** "Free", "GHS 150", or null when nobody has recorded a price. */
export function eventPrice(cost: number | null): string | null {
  if (cost == null) return null;
  return Number(cost) === 0 ? "Free" : `GHS ${Math.round(Number(cost)).toLocaleString()}`;
}
