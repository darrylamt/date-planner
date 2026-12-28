import { instagramUrl, longDate, time12 } from "./format";
import { dishName } from "./menuSheet";
import { occasionCard, type OccasionCard } from "./occasionCard";
import { AUDIENCE_BADGE } from "./planConstants";
import { minutesOf, skyAt, type Sky } from "./sky";
import { tidyName } from "./tidyName";
import type { ItineraryStop, SavedPlan } from "./types";

/**
 * A plan as its guest sees it (owner, 28 Dec 2026: "redesign and rebuild the
 * public pages, all of them").
 *
 * The page, its title in a chat and the picture above that title are all made
 * from this, so what a guest may not know is decided in one place, on the
 * server:
 *   - no money anywhere. Dishes go by name, never by price, and nothing here
 *     carries a total. The person who made the plan sees every figure in their
 *     own app.
 *   - Surprise mode (0112, Pro): a stop whose time has not come is replaced
 *     whole. Its name, area, photo, pin and links never leave the server.
 */
export interface GuestStop {
  key: string;
  /** "6:30 PM", and the sky at that hour. */
  time: string;
  sky: Sky;
  /** The place, or the event when that is what the stop is for. */
  name: string;
  /** "Dinner". Null where the heading is the event's own name. */
  what: string | null;
  /** "Osu", or "Artopiia, East Legon" under an event. */
  at: string | null;
  /** "Ladies only", said on the stop so nobody forwards it to a friend it leaves out. */
  audience: string | null;
  /** A sentence on what happens there. */
  say: string | null;
  /** What else is on that night. */
  on: string[];
  /** Who is running the night, where the event names them (0071). */
  host: { name: string; logo: string | null } | null;
  order: { item: string; qty: number }[];
  image: string | null;
  /** The picture is the event's poster, which is shown whole: cropped, it loses its date. */
  poster: boolean;
  directions: string | null;
  instagram: string | null;
  /** The way to the next stop. */
  ride: { mins: number; to: string | null; steps: boolean } | null;
  /** A stop still kept secret, and when it shows itself. */
  revealAt: number | null;
}

export interface GuestPlan {
  card: OccasionCard;
  /** "Saturday 9 January", and "Saturday". */
  date: string;
  weekday: string;
  /** "6:30 PM": when the first stop starts. Not always the time asked for: a plan built round an event waits for it. */
  from: string;
  sky: Sky;
  /** "Cantonments, then Osu". */
  where: string | null;
  startsAt: number | null;
  endsAt: number | null;
  /** Whether it still takes answers, as the API has it: until the end of the day after. */
  open: boolean;
  note: string | null;
  stops: GuestStop[];
}

const DAY = 86_400_000;
const MONEY = /\bGHS\b|GH₵|₵|\bcedis?\b/i;

/** Metres between two stops, or null when either has no pin. */
function apart(a: ItineraryStop, b: ItineraryStop): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  return Math.hypot((a.lat - b.lat) * 110_600, (a.lng - b.lng) * 110_700);
}

/** "FRENCH DINNER" as the planner heads it, "French dinner" as a person would write it. */
const calm = (label: string) => {
  const t = label.trim();
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase().replace(/\bvr\b/g, "VR").replace(/\bdj\b/g, "DJ") : t;
};

/**
 * When each stop starts, in ms. Accra keeps GMT all year, so the plan's own
 * clock is UTC. A stop at 12:20 AM after one at 10 PM is on the next day.
 */
function arrivals(plan: Pick<SavedPlan, "inputs" | "itinerary">): (number | null)[] {
  const midnight = Date.parse(`${plan.inputs.date}T00:00:00Z`);
  if (Number.isNaN(midnight)) return (plan.itinerary.stops ?? []).map(() => null);
  let before = 0;
  return (plan.itinerary.stops ?? []).map((st, i) => {
    let at = minutesOf(st.arrival_time) ?? (i === 0 ? minutesOf(plan.inputs.startTime) : null);
    if (at == null) return null;
    while (at < before) at += 1440;
    before = at;
    return midnight + at * 60_000;
  });
}

export function guestPlan(plan: Pick<SavedPlan, "inputs" | "itinerary"> & { planner_note?: string | null }, { surprise, now }: { surprise: boolean; now: number }): GuestPlan {
  const { inputs, itinerary } = plan;
  const real = itinerary.stops ?? [];
  const at = arrivals(plan);
  const hop = (i: number) => Math.max(1, Math.round(itinerary.hops?.[i]?.mins ?? 12));

  /*
   * A hidden stop shows itself when it is time to leave for it: its own start
   * less the ride. That is when the stop before it ends, except where the plan
   * waits for something that starts at a fixed time, and there it must not
   * show an hour early. A plan whose times cannot be read keeps its secrets.
   */
  const revealAt = real.map((_, i) => (!surprise || i === 0 ? null : at[i] == null ? Infinity : at[i]! - hop(i - 1) * 60_000));
  const hidden = (i: number) => revealAt[i] != null && now < revealAt[i]!;
  // The sentence about one stop sometimes looks ahead to the next ("before cocktails at…"): not while that one is a secret.
  const secrets = real.filter((_, i) => hidden(i)).map((st) => tidyName(st.name).toLowerCase().split(/\s+/).filter((w) => w.length > 3)[0] ?? st.name.toLowerCase());
  const sayable = (text: string | null | undefined) => {
    const t = text?.trim();
    return !t || MONEY.test(t) || secrets.some((w) => t.toLowerCase().includes(w)) ? null : t;
  };

  const stops: GuestStop[] = real.map((st, i) => {
    const base = { time: st.arrival_time, sky: skyAt(st.arrival_time) };
    const next = real[i + 1];
    const steps = next ? (apart(st, next) ?? 1000) < 120 : false;
    const ride = next ? { mins: hop(i), to: hidden(i + 1) || next.area === st.area ? null : next.area || null, steps: steps && !hidden(i + 1) } : null;
    if (hidden(i)) {
      const ends = revealAt[i]!;
      return {
        ...base, key: `hidden-${i}`, name: "A surprise", what: null, at: null, audience: null, say: null, on: [], host: null, order: [],
        image: null, poster: false, directions: null, instagram: null, ride: ride && { ...ride, to: null, steps: false }, revealAt: Number.isFinite(ends) ? ends : null,
      };
    }
    const event = st.event ? tidyName(st.event.title) : st.kind === "event" ? tidyName(st.label || st.name) : null;
    const place = tidyName(st.name);
    const image = st.images?.[0] ?? st.image_url ?? null;
    return {
      ...base,
      key: `${st.venue_id}-${i}`,
      name: event ?? place,
      what: event ? null : calm(st.label ?? "") || null,
      at: [event && place !== event ? place : null, st.area].filter(Boolean).join(", ") || null,
      audience: st.event?.audience ? AUDIENCE_BADGE[st.event.audience] : null,
      say: sayable(st.what_to_do),
      // Without the cover: the guest's copy carries no money anywhere.
      on: (st.whats_on ?? []).map((line) => line.replace(/, GHS [\d,.]+ in/, "").trim()).filter((line) => sayable(line)),
      host: st.event?.organiser_name ? { name: st.event.organiser_name, logo: st.event.organiser_logo_url ?? null } : null,
      // The door is left out: without its figure it says nothing. So is the line a place with no menu has instead of dishes ("about GHS 190 to 320 a head").
      order: (st.orders ?? []).filter((o) => !o.door && o.qty > 0 && !MONEY.test(o.item)).map((o) => ({ item: dishName(o.item), qty: o.qty })),
      image,
      poster: Boolean(image && st.event?.image_url && image === st.event.image_url),
      directions: st.google_maps_url ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([place, st.area].filter(Boolean).join(", "))}`,
      instagram: instagramUrl(st.instagram_handle),
      ride,
      revealAt: null,
    };
  });

  const date = longDate(inputs.date).replace(",", "");
  const last = real.length - 1;
  const startsAt = at[0] ?? null;
  const areas = [...new Set(real.map((st) => st.area).filter(Boolean))];
  const day = Date.parse(`${inputs.date}T00:00:00Z`);

  return {
    card: occasionCard(inputs, minutesOf(real[0]?.arrival_time ?? inputs.startTime)),
    date,
    weekday: date.split(" ")[0],
    from: real[0]?.arrival_time ?? time12(inputs.startTime),
    sky: skyAt(real[0]?.arrival_time ?? inputs.startTime),
    where: surprise ? (areas[0] ? `Starts in ${areas[0]}` : null) : areas.length > 2 ? `Starts in ${areas[0]}` : areas.join(", then ") || null,
    startsAt,
    endsAt: startsAt == null ? null : Math.max(startsAt + 60 * 60_000, (at[last] ?? startsAt) + (real[last]?.duration_mins ?? 60) * 60_000),
    open: !Number.isNaN(day) && now < day + 2 * DAY,
    note: plan.planner_note?.trim() || null,
    stops,
  };
}

/** "Le Pavillon Restaurant, The Mix Gallery and Kaya", and for a surprise only where it starts. */
export function whereInWords(plan: Pick<SavedPlan, "inputs" | "itinerary">, surprise: boolean): string {
  // Kept as it was sent: chat apps hold on to a preview, so it never says more than the first stop of a surprise.
  const names = guestPlan(plan, { surprise, now: -Infinity }).stops.map((st) => st.name);
  if (surprise) return names.length > 1 ? `${names[0]}, then a surprise` : names[0] ?? "";
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "";
}
