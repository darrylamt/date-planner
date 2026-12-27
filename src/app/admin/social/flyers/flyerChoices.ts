import { isFormat, type Format } from "@/lib/flyerLook";
import { foldIncludes } from "@/lib/fold";
import { DAY, MONTH, addDays, datesOf, shortDate, weekday } from "@/lib/lineupText";
import { tidyName } from "@/lib/tidyName";

/*
 * What the Flyer maker offers and what it holds while a flyer is made: the
 * events, places and pictures to choose from, and the flyer as its boxes
 * show it. A plain file, so the page can read the events on the server and
 * the browser can do the rest.
 */

// ── Events ──────────────────────────────────────────────────────────────

/** An event to pick: one entry however many dates it has. */
export interface EventChoice {
  title: string;
  /** Every date coming up, first first, each with its own event row. */
  on: { date: string; id: string }[];
  /** The dates run without a gap: one event over days (a festival), not a weekly night. */
  run: boolean;
  time: string | null;
  venue: string | null;
  area: string | null;
  price: string | null;
  thumb: string | null;
  /** A class or a workshop, not a night out (0122). */
  activity: boolean;
}

export interface EventRow {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  cost_ghs: number | null;
  image_url: string | null;
  is_activity: boolean | null;
  venue_id: string | null;
  venues: { name: string; image_url: string | null; areas: { name: string } | null } | null;
  areas: { name: string } | null;
}
export const EVENT_COLUMNS = "id, title, event_date, start_time, cost_ghs, image_url, is_activity, venue_id, venues(name, image_url, areas(name)), areas(name)";

/** A small square of a Cloudinary picture (most events' photos), not the full one, for a page of cards. */
function thumb(url: string | null): string | null {
  const m = url?.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/);
  return m ? `${m[1]}c_fill,w_160,h_160,q_auto,f_auto/${m[2]}` : url;
}
const time12 = (t: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

/** Rows in date order to one entry each: the same name at the same place, its dates together. */
export function eventChoices(rows: EventRow[]): EventChoice[] {
  const groups = new Map<string, EventRow[]>();
  for (const e of rows) {
    const key = `${e.title.trim().toLowerCase()}|${e.venue_id ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.values()].map((dates) => {
    const on: EventChoice["on"] = [];
    for (const r of dates) if (!on.some((o) => o.date === r.event_date)) on.push({ date: r.event_date, id: r.id });
    const e = dates[0];
    const cost = e.cost_ghs == null ? null : Number(e.cost_ghs);
    return {
      title: tidyName(e.title),
      on,
      /*
       * A short run without a gap is one event over days (a festival, up to
       * four); dates with gaps between them repeat, and so does a long
       * unbroken run (a class held daily), so neither crowds out the one-offs.
       */
      run: on.length <= 4 && on.every((o, i) => i === 0 || o.date === addDays(on[i - 1].date, 1)),
      time: time12(e.start_time),
      venue: e.venues?.name ? tidyName(e.venues.name) : null,
      area: e.venues?.areas?.name ?? e.areas?.name ?? null,
      price: cost == null ? null : cost === 0 ? "Free" : `GHS ${Math.round(cost)}`,
      thumb: thumb(e.image_url ?? e.venues?.image_url ?? null),
      activity: Boolean(e.is_activity),
    };
  });
}

export type When = "weekend" | "week" | "month" | "all";
export const WHEN: { id: When; label: string }[] = [
  { id: "weekend", label: "This weekend" },
  { id: "week", label: "Next 7 days" },
  { id: "month", label: "Next 30 days" },
  { id: "all", label: "Next 60 days" },
];

/** The dates a window covers: Friday to Sunday for the weekend (the coming one, Monday to Thursday). */
export function windowOf(when: When, today: string): [string, string] {
  if (when === "weekend") {
    const d = weekday(today);
    const fri = addDays(today, d === 0 ? -2 : 5 - d);
    return [fri < today ? today : fri, addDays(fri, 2)];
  }
  return [today, addDays(today, when === "week" ? 6 : when === "month" ? 29 : 60)];
}

/** An event as its card shows it in a window: the whole run of a festival, or the first date in it of one that repeats. */
export interface Shown {
  e: EventChoice;
  id: string;
  first: string;
  last: string;
  more: number;
}
export function shownIn(events: EventChoice[], [from, to]: [string, string], typed: string, repeats: boolean): Shown[] {
  const out: Shown[] = [];
  for (const e of events) {
    // Weekly and daily ones only when asked for: they are not news.
    if (!repeats && !e.run && e.on.length >= 3) continue;
    if (typed && !foldIncludes(`${e.title} ${e.venue ?? ""} ${e.area ?? ""}`, typed)) continue;
    const last = e.on[e.on.length - 1].date;
    if (e.run) {
      if (last >= from && e.on[0].date <= to) out.push({ e, id: e.on[0].id, first: e.on[0].date, last, more: 0 });
      continue;
    }
    const inside = e.on.find((o) => o.date >= from && o.date <= to);
    if (inside) out.push({ e, id: inside.id, first: inside.date, last: inside.date, more: e.on.length - 1 });
  }
  return out.sort((a, b) => a.first.localeCompare(b.first) || Number(!a.e.run) - Number(!b.e.run) || a.e.title.localeCompare(b.e.title));
}

/** "Sat 2 Jan", "Fri–Sun 1–3 Jan". */
export const daysLabel = (first: string, last: string) =>
  first === last ? `${DAY[weekday(first)]} ${shortDate(first)}` : `${DAY[weekday(first)]}–${DAY[weekday(last)]} ${shortDate(first).split(" ")[0]}–${shortDate(last)}`;

// ── Places ──────────────────────────────────────────────────────────────

export interface PlaceChoice {
  id: string;
  name: string;
  area: string | null;
  thumb: string | null;
}
export interface PlaceRow {
  id: string;
  name: string;
  image_url: string | null;
  areas: { name: string } | null;
}
export const PLACE_COLUMNS = "id, name, image_url, areas(name)";
export const placeChoice = (v: PlaceRow): PlaceChoice => ({ id: v.id, name: tidyName(v.name), area: v.areas?.name ?? null, thumb: thumb(v.image_url) });

/** A picture, by whose it is. A film's poster is found by one of its showings. */
export interface PhotoChoice {
  kind: "event" | "film" | "venue";
  id: string;
  name: string;
  more: string;
}

// ── The flyer, as its boxes hold it ─────────────────────────────────────

export type Layout = "schedule" | "list" | "photo" | "text";
export interface Line {
  date: string;
  title: string;
  day: string;
  sub: string;
}
export interface Section {
  heading: string;
  rows: Line[];
}
export interface FlyerDraft {
  layout: Layout;
  theme: string;
  format: Format;
  eyebrow: string;
  title: string;
  title2: string;
  cta: string;
  sections: Section[];
  sub: string;
  chip: string;
  badge: string;
  body: string;
  photo: { kind: PhotoChoice["kind"]; id: string } | null;
}

/** The most lines the picture route takes. */
export const MOST_LINES = 24;
export const CTA = "Plan it on the Duro! app";
export const blankLine = (): Line => ({ date: "", title: "", day: "", sub: "" });

/** A flyer's spec into its boxes. Whatever it lacks is an empty one. */
export function draftOf(spec: Record<string, unknown>): FlyerDraft {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const sections = (Array.isArray(spec.sections) ? spec.sections : []) as { heading?: unknown; rows?: unknown }[];
  const layout = (["schedule", "list", "photo", "text"] as const).find((l) => l === spec.layout) ?? "schedule";
  return {
    layout,
    theme: str(spec.theme) || "rose",
    format: isFormat(spec.format) ? spec.format : "post",
    eyebrow: str(spec.eyebrow),
    title: str(spec.title),
    title2: str(spec.title2),
    cta: str(spec.cta),
    sections: sections.length
      ? sections.map((s) => ({
          heading: str(s.heading),
          rows: ((Array.isArray(s.rows) ? s.rows : []) as Partial<Record<keyof Line, unknown>>[]).map((r) => ({ date: str(r.date), title: str(r.title), day: str(r.day), sub: str(r.sub) })),
        }))
      : [{ heading: "", rows: [] }],
    sub: str(spec.sub),
    chip: str(spec.chip),
    badge: str(spec.badge),
    body: str(spec.body),
    photo: str(spec.eventId) ? { kind: "event", id: str(spec.eventId) } : str(spec.filmId) ? { kind: "film", id: str(spec.filmId) } : str(spec.venueId) ? { kind: "venue", id: str(spec.venueId) } : null,
  };
}

/** The boxes into a spec, as /api/flyer reads it. */
export function specOf(d: FlyerDraft): Record<string, unknown> {
  const common = { layout: d.layout, theme: d.theme, format: d.format, eyebrow: d.eyebrow || undefined, cta: d.cta || undefined, title: d.title };
  if (d.layout === "photo")
    return {
      ...common,
      sub: d.sub || undefined,
      chip: d.chip || undefined,
      badge: d.badge || undefined,
      ...(d.photo ? { [d.photo.kind === "event" ? "eventId" : d.photo.kind === "film" ? "filmId" : "venueId"]: d.photo.id } : {}),
    };
  if (d.layout === "text") return { ...common, title2: d.title2 || undefined, body: d.body || undefined };
  return {
    ...common,
    title2: d.title2 || undefined,
    sections: d.sections
      .map((s) => ({ heading: s.heading || undefined, rows: s.rows.filter((r) => r.title.trim()).map((r) => ({ date: r.date, title: r.title, day: r.day || undefined, sub: r.sub || undefined })) }))
      .filter((s) => s.rows.length),
  };
}

/** An event as a line, filled in the way a lineup fills it. */
export function lineOf(e: EventChoice): Line {
  const { date, day } = datesOf(e.on[0].date, e.run ? e.on[e.on.length - 1].date : e.on[0].date);
  return { date, day, title: e.title, sub: [[e.venue, e.area].filter(Boolean).join(", "), e.price].filter(Boolean).join(" · ") };
}

/** How far off a written date is, counting from this month: "2 Jan" comes after "26–27 Dec". null when it isn't one. */
function order(date: string, today: string): number | null {
  const m = date.match(/^\s*(\d{1,2})\b.*?\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
  if (!m) return null;
  const month = MONTH.findIndex((x) => x.slice(0, 3).toLowerCase() === m[2].toLowerCase());
  return ((month - Number(today.slice(5, 7)) + 13) % 12) * 31 + Number(m[1]);
}

/** A line put in where its date falls, under its month when the list is in months. */
export function withLine(sections: Section[], line: Line, today: string): Section[] {
  const at = order(line.date, today) ?? Infinity;
  const before = (r: Line) => (order(r.date, today) ?? -1) <= at;
  const month = line.date.match(/[A-Z][a-z]{2}/)?.[0];
  let si = sections.findIndex((s) => month && s.heading.toLowerCase().startsWith(month.toLowerCase()));
  // Else beside the last one that comes before it.
  if (si < 0) si = Math.max(0, sections.map((s) => s.rows.some(before)).lastIndexOf(true));
  return sections.map((s, i) => {
    if (i !== si) return s;
    const rows = s.rows.filter((r) => r.title.trim() || r.date.trim());
    const next = rows.findIndex((r) => !before(r));
    return { ...s, rows: next < 0 ? [...rows, line] : [...rows.slice(0, next), line, ...rows.slice(next)] };
  });
}

/** A line one up or one down, past a heading when it is at the end of its section. */
export function moved(sections: Section[], si: number, ri: number, by: -1 | 1): Section[] {
  const next = sections.map((s) => ({ ...s, rows: [...s.rows] }));
  const [line] = next[si].rows.splice(ri, 1);
  if (ri + by >= 0 && ri + by <= next[si].rows.length) next[si].rows.splice(ri + by, 0, line);
  else if (by < 0) next[si - 1].rows.push(line);
  else next[si + 1].rows.unshift(line);
  return next;
}
