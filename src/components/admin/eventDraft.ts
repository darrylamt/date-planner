import type { Audience, EventRow } from "@/lib/types";
import type { Place } from "./VenueBox";

/**
 * An event as its form holds it, and back again. Apart from the form because
 * the page fills it in on the server, which cannot call into a browser file.
 */
export interface Draft {
  title: string;
  description: string;
  category: string;
  /** "auto" until somebody says: the database works it out from the title and kind (guess_is_activity, 0122). */
  kind: "auto" | "event" | "activity";
  place: Place | null;
  area_id: string;
  /** One, except for a new event that runs on several: each becomes a row. */
  days: string[];
  start_time: string;
  cost: string;
  booking_url: string;
  reservation_required: boolean;
  contact_phone: string;
  audience: Audience;
  vibe_tags: string[];
  image_url: string;
  source_url: string;
  is_active: boolean;
}

export const BLANK: Draft = {
  title: "",
  description: "",
  category: "",
  kind: "auto",
  place: null,
  area_id: "",
  days: [],
  start_time: "",
  cost: "",
  booking_url: "",
  reservation_required: false,
  contact_phone: "",
  audience: "everyone",
  vibe_tags: [],
  image_url: "",
  source_url: "",
  is_active: true,
};

export const draftOf = (e: EventRow & { is_active?: boolean }, place: Place | null): Draft => ({
  title: e.title,
  description: e.description ?? "",
  category: e.category,
  kind: typeof e.is_activity === "boolean" ? (e.is_activity ? "activity" : "event") : "auto",
  place,
  area_id: e.area_id,
  days: [e.event_date],
  start_time: e.start_time?.slice(0, 5) ?? "",
  cost: e.cost_ghs === null ? "" : String(Number(e.cost_ghs)),
  booking_url: e.booking_url ?? "",
  reservation_required: e.reservation_required ?? false,
  contact_phone: e.contact_phone ?? "",
  audience: e.audience ?? "everyone",
  vibe_tags: e.vibe_tags ?? [],
  image_url: e.image_url ?? "",
  source_url: e.source_url ?? "",
  is_active: e.is_active !== false,
});

/** The row a draft makes, all but its day. An empty box is null: unknown, which is not the same as nothing. */
export const rowOf = (d: Draft) => ({
  title: d.title.trim(),
  description: d.description.trim() || null,
  category: d.category,
  is_activity: d.kind === "auto" ? null : d.kind === "activity",
  // An event is where its venue is.
  venue_id: d.place?.id ?? null,
  area_id: d.place?.area_id ?? d.area_id,
  start_time: d.start_time || null,
  cost_ghs: d.cost.trim() === "" ? null : Number(d.cost),
  booking_url: d.booking_url.trim() || null,
  reservation_required: d.reservation_required,
  contact_phone: d.contact_phone.trim() || null,
  audience: d.audience,
  vibe_tags: d.vibe_tags,
  image_url: d.image_url.trim() || null,
  source_url: d.source_url.trim() || null,
  is_active: d.is_active,
});
type Row = ReturnType<typeof rowOf>;

/**
 * Only what was changed. Saved to every date of an event, it leaves alone
 * what differs between them, and two people working on one event don't put
 * back each other's old values.
 */
export function changesTo(before: Draft, after: Draft): Partial<Row> {
  const [a, b] = [rowOf(before), rowOf(after)];
  return Object.fromEntries((Object.keys(b) as (keyof Row)[]).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => [k, b[k]]));
}
