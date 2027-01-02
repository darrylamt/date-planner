import { filmSlugOf } from "./films";
import { ghs, instagramUrl, time12 } from "./format";
import { calmName } from "./menuKinds";
import { withoutBranch } from "./nameFit";
import type { ItineraryStop } from "./types";

/*
 * What a plan's page says about one of its stops (2 Jan 2027), worked out in
 * one place: the words on the photo, what can be done there, and which
 * picture it opens on.
 */

/** "5:30 PM" as it is written on the page: "5:30 pm". */
export const clockSays = (t: string) => t.trim().replace(/\s*([AP])M$/i, (_, h: string) => ` ${h.toLowerCase()}m`);
/** The same on the road, where five of them share a line: "5:30". */
export const clockBare = (t: string) => t.trim().replace(/\s*[AP]M$/i, "");
/** "20:00" from an event: "8 pm". */
const startsAt = (t: string) => clockSays(time12(t)).replace(":00", "");

/** "About 2 hours here". To the nearest half, because that is all it is. */
export function staySays(mins: number): string | null {
  if (!mins || mins < 10) return null;
  if (mins < 55) return `About ${Math.round(mins / 5) * 5} minutes here`;
  const halves = Math.round(mins / 30);
  const whole = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  if (whole === 1) return half ? "About an hour and a half here" : "About an hour here";
  return `About ${whole}${half ? "½" : ""} hours here`;
}

const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

export interface StopFacts {
  /** What the stop is for: the event's own title, or the place. */
  title: string;
  /** "Dinner in North Ridge", or where the event is. */
  where: string;
  /** What the arrival time cannot say: when it starts, or who may come. */
  note: string | null;
  /** The film's own page, when it is one. */
  film: string | null;
  images: string[];
  /** The first of them is an event's poster, which is shown whole. */
  poster: boolean;
  /** Where its tickets are sold. */
  tickets: string | null;
  ticketLabel: string;
  canReserve: boolean;
  /** Its order can be changed. */
  editable: boolean;
  /** Somewhere to do something, and not only to eat. */
  activity: boolean;
  reason: string;
  price: string;
  instagram: string | null;
  /** The organiser's number, as the phone dials it. */
  organiser: string | null;
  maps: string;
  /** Written large and faint across a stop with no picture. */
  words: string[];
}

export function factsOf(stop: ItineraryStop): StopFacts {
  const event = stop.event ?? null;
  const movie = Boolean(event?.id?.startsWith("movie:"));
  const activity = stop.venue_type === "activity" || stop.venue_type === "outdoor";
  // "Snowman - Osu", under "Dessert in Osu", says Osu twice.
  const title = event?.title ?? withoutBranch(stop.name, stop.area);
  const label = sentence(stop.label ?? "");
  // A plan saved before places had galleries carries one picture and nothing else.
  const images = stop.images?.length ? stop.images : stop.image_url ? [stop.image_url] : [];
  const tickets = event?.booking_url?.trim() || null;

  const starts = event?.start_time ? startsAt(event.start_time) : null;
  const who = event?.audience === "women" ? "Ladies only" : event?.audience && event.audience !== "everyone" ? "Men only" : null;
  const begins = movie ? (starts ? `Showing at ${starts}` : null) : starts && starts !== clockSays(stop.arrival_time).replace(":00", "") ? `Starts ${starts}` : null;

  const guessed = stop.orders.some((o) => o.estimate);
  const cost = Number(stop.est_cost_ghs) || 0;
  const price = cost > 0 ? `${guessed ? "About " : ""}${ghs(cost)}` : stop.orders.length || activity || event ? "Free" : "Choose what to order";

  const dishes = stop.orders.filter((o) => !o.estimate && !o.door && !/estimate/i.test(o.item)).map((o) => calmName(o.item).replace(/\s*\(.*$/, ""));
  const words = [...new Set(dishes.length >= 4 ? dishes : [...dishes, title, ...(event ? [stop.name] : [label]), stop.area])].filter(Boolean);
  // Three words on lines that each begin three along would all begin the same.
  if (words.length % 3 === 0) words.pop();

  return {
    title,
    where: event ? [title === stop.name ? null : stop.name, stop.area].filter(Boolean).join(", ") : [label, stop.area].filter(Boolean).join(" in "),
    note: [begins, who].filter(Boolean).join("  ·  ") || null,
    film: movie ? filmSlugOf(event?.booking_url) : null,
    images,
    poster: Boolean(event?.image_url) && images[0] === event?.image_url,
    tickets,
    ticketLabel: movie ? "Book seats" : event?.reservation_required ? "Book a spot" : "Tickets",
    // Every restaurant, and not only the ones that insist on it: a table for a Saturday is worth asking for at most of them.
    canReserve: !tickets && (stop.venue_type === "restaurant" || Boolean(stop.reservation_required) || event?.reservation_required === true) && !stop.reservation_requested,
    editable: stop.kind !== "event",
    activity,
    reason: stop.what_to_do?.trim() || stop.why_this_fits?.trim() || event?.description?.trim() || "",
    price,
    instagram: instagramUrl(stop.instagram_handle),
    organiser: event?.contact_phone?.replace(/[^\d+]/g, "") || null,
    maps: stop.google_maps_url ?? `https://maps.apple.com/?q=${encodeURIComponent(`${stop.name} ${stop.area} Accra`)}`,
    words,
  };
}
