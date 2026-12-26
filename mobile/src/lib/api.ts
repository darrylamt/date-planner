import { Platform } from "react-native";
import { isVisitor } from "./visitor";
import Constants from "expo-constants";
import { getDeviceId } from "./deviceId";
import { supabase } from "./supabase";
import type { GenerateResponse, Itinerary, PlanInputs } from "./types";

/**
 * The planner endpoints live on the deployed web app because they hold the
 * server-side Anthropic key. Native fetch is not subject to CORS, so these
 * are the same routes the website calls, unchanged.
 */
const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

if (!BASE) {
  console.warn("EXPO_PUBLIC_API_URL is unset, plan generation will fail.");
}

/** Generation can take a while; fail loudly rather than hanging forever. */
const TIMEOUT_MS = 90_000;

async function postJson<T>(path: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    // The routes return structured JSON on failure too, so parse either way.
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Who a plan is for, so it can lean towards what they keep (the server's
 * taste.ts): this phone's random id, and the account's token when signed in.
 * Neither is needed; without them the plan is the same for everybody.
 */
async function whoIsAsking(): Promise<Record<string, string>> {
  /*
   * Imported at the top rather than with import() (30 Oct 2026). From the
   * 27 Oct update this threw on phones, every time: no device, no sign-in and
   * no platform reached the plan log, so plans ignored the person's taste.
   * import("react-native") is the likely reason, since on a phone it copies
   * every export of the package. Each part now fails on its own.
   */
  const headers: Record<string, string> = {
    "x-duro-platform": Platform.OS,
    "x-duro-version": Constants.expoConfig?.version ?? "",
  };
  try {
    headers["x-duro-device"] = await getDeviceId();
  } catch {
    // Without it the plan is the same, only not counted to this phone.
  }
  try {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Signed out, as far as this plan knows.
  }
  return headers;
}

export async function generatePlan(inputs: PlanInputs): Promise<GenerateResponse> {
  try {
    // "I'm visiting Ghana" (visitor.ts): sights at their visitor price.
    return await postJson<GenerateResponse>("/api/generate", { ...inputs, visitor: (await isVisitor()) || undefined }, await whoIsAsking());
  } catch (e) {
    const aborted = (e as Error)?.name === "AbortError";
    return {
      status: "error",
      message: aborted
        ? "That took too long. Your answers are safe, try again."
        : "We couldn't reach the planner. Check your connection and try again.",
    };
  }
}


/** What can be reported about a venue, in the order the sheet offers them. */
export type ReportType =
  | "price"
  | "closed"
  | "phone"
  | "wrong_info"
  | "aesthetics"
  | "other";

/**
 * Tell us something is wrong with a venue.
 *
 * Deliberately forgiving: a report is a courtesy, not a transaction, so a
 * failure here is swallowed into a soft result rather than thrown. Losing one
 * report matters far less than interrupting someone mid-evening with an error
 * about a tap they made in passing.
 */
export async function reportVenue(input: {
  venueId: string;
  reportType: ReportType;
  suggestedPriceGhs?: number | null;
  /** Stars out of 5, for an aesthetics report. */
  rating?: number | null;
  note?: string;
}): Promise<{ ok: boolean; duplicate: boolean }> {
  try {
    const res = await postJson<{ ok: boolean; duplicate?: boolean }>("/api/reports", {
      ...input,
      deviceId: await getDeviceId(),
    });
    return { ok: Boolean(res.ok), duplicate: Boolean(res.duplicate) };
  } catch {
    return { ok: false, duplicate: false };
  }
}

/** Which part of Duro went wrong, in the reporter's terms. */
export type IssueArea = "chat" | "plan" | "account" | "payment" | "other";

/**
 * Tell us Duro is broken, as opposed to a venue being wrong.
 *
 * Forgiving in the same way reportVenue is, and for a sharper reason: this is
 * most often tapped by somebody who has just been stopped by a failure, so an
 * error on top of an error is the one response guaranteed to lose the report.
 * The caller shows the same thanks either way.
 */
export async function reportIssue(input: {
  area: IssueArea;
  message: string;
  context?: {
    conversationId?: string;
    planId?: string;
    lastError?: string;
    screen?: string;
    platform?: string;
    appVersion?: string;
    buildNumber?: string;
  };
}): Promise<{ ok: boolean }> {
  try {
    const res = await postJson<{ ok: boolean }>("/api/issues", {
      ...input,
      deviceId: await getDeviceId(),
    });
    return { ok: Boolean(res.ok) };
  } catch {
    return { ok: false };
  }
}

/**
 * "Does this feel <vibe>?", answered under a plan.
 *
 * Sent again when they add a reason; the server keeps one answer per device
 * per plan, so the second call replaces the first. Never throws: a lost
 * answer is not worth an error on screen.
 */
export async function sendVibeFeedback(input: {
  planKey: string;
  vibes: string[];
  occasion?: string;
  venueIds: string[];
  fits: boolean;
  reason?: string;
}): Promise<{ ok: boolean }> {
  try {
    const res = await postJson<{ ok: boolean }>("/api/vibe-feedback", {
      ...input,
      deviceId: await getDeviceId(),
    });
    return { ok: Boolean(res.ok) };
  } catch {
    return { ok: false };
  }
}

/**
 * What can be picked up on the way to this plan.
 *
 * The server filters by occasion and by whether the vendor could have it ready
 * in time, so anything that comes back can genuinely be collected.
 */
export async function fetchPickups(
  occasion: string,
  date: string,
  startTime: string
): Promise<import("./pickups").GiftVendor[]> {
  if (!BASE) return [];
  try {
    const params = new URLSearchParams({ occasion, date, startTime });
    const res = await fetch(`${BASE}/api/pickups?${params}`);
    if (!res.ok) return [];
    const json = await res.json();
    return (json.vendors ?? []) as import("./pickups").GiftVendor[];
  } catch {
    // A pickup is an extra. Losing it should never disturb the plan itself.
    return [];
  }
}

/* ── getting there ───────────────────────────────────────────────────── */

export interface TripStop {
  id: string;
  name: string;
  label: string;
  lat: number;
  lng: number;
}
export interface TripLine {
  id: string;
  name: string;
  headsign: string | null;
  headwayMins: number | null;
  status: "unchecked" | "confirmed";
  calledAs: string | null;
  fareMin: number | null;
  fareMax: number | null;
  notes: string | null;
  checkedOn: string | null;
}
export type TripStep =
  | { kind: "walk"; toLabel: string; minutes: number; meters: number }
  | { kind: "ride"; line: TripLine; board: TripStop; alight: TripStop; stopsBetween: number; minutes: number; waitMinutes: number }
  | { kind: "taxi"; fromLabel: string; toLabel: string; minutes: number; costGhs: number; reason: string };
export interface TripOption {
  kind: "trotro" | "trotro+taxi" | "taxi" | "walk";
  steps: TripStep[];
  minutes: number;
  trotroFareMin: number | null;
  trotroFareMax: number | null;
  taxiGhs: number;
  unchecked: boolean;
}

/** Walk, trotro and taxi options between two places, from the server's route map. */
export async function planTrip(
  from: { lat: number; lng: number; label?: string } | { venueId: string },
  toVenueId: string
): Promise<{ options: TripOption[]; landmark: string | null } | { error: string }> {
  try {
    const res = await fetch(`${BASE}/api/transit/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: { venueId: toVenueId } }),
    });
    const body = await res.json();
    if (!res.ok) return { error: body.error ?? "Could not work out the way there." };
    return { options: body.options as TripOption[], landmark: body.access?.landmark ?? null };
  } catch {
    return { error: "Could not reach the route planner. Check your connection." };
  }
}

/** What a place costs, as precisely as it is known (the server's PriceNote). */
export type SpotPrice =
  | { basis: "free" }
  | { basis: "menu"; typical_per_person_ghs: number; mains_ghs?: [number, number] }
  | { basis: "estimated"; per_person_range_ghs: [number, number] }
  | { basis: "unknown" };

/** One answer to "Where next?" (see /api/next-spot). */
export interface NextSpot {
  id: string;
  name: string;
  area: string;
  type: string;
  image_url: string | null;
  blurb: string | null;
  km: number;
  mins: number;
  fare_ghs: number;
  price: SpotPrice;
  /** What a visit of this kind costs (drinks at a bar). Absent from an older server. */
  visit?: { what: string; ghs: number } | null;
  open: "open" | "unknown";
  hours: string;
  lat: number | null;
  lng: number | null;
  /** Set when this is an event rather than a place (the Events mood). */
  event?: { title: string; venue: string; starts: string; fixed: boolean; /** A film, by its slug (/film/<slug>). */ film?: string };
}

/**
 * A few places to go next, best first. Null when it could not be asked; an
 * empty list when it was, and nothing open and priced is near.
 */
export async function fetchNextSpots(input: {
  /** Where to look from: a stop of the plan, where the phone is, or an area. One is enough. */
  anchorVenueId?: string | null;
  near?: { lat: number; lng: number };
  areaId?: string;
  /** Kinds of place, when the mood picked names them. */
  kinds?: string[];
  date: string;
  time: string;
  occasion?: string;
  vibes: string[];
  partySize: number;
  city?: string;
  exclude: string[];
  /** Up to eight, for the wheel; six otherwise. An older server sends six regardless. */
  count?: number;
}): Promise<{ spots: NextSpot[]; from: { lat: number; lng: number } | null } | null> {
  try {
    const res = await postJson<{ spots?: NextSpot[]; from?: { lat: number; lng: number } | null }>("/api/next-spot", {
      anchor_venue_id: input.anchorVenueId ?? null,
      ...(input.near ? { lat: input.near.lat, lng: input.near.lng } : {}),
      ...(input.areaId ? { area_id: input.areaId } : {}),
      ...(input.kinds?.length ? { kinds: input.kinds } : {}),
      date: input.date,
      time: input.time,
      occasion: input.occasion,
      vibes: input.vibes,
      party_size: input.partySize,
      city: input.city,
      exclude: input.exclude,
      ...(input.count ? { count: input.count } : {}),
    });
    return res.spots ? { spots: res.spots, from: res.from ?? null } : null;
  } catch {
    return null;
  }
}

/* ── trips ───────────────────────────────────────────────────────────── */

export interface TripPlaceRoute {
  id: string;
  from: string;
  to: string;
  bothWays: boolean;
  mode: "bus" | "trotro" | "car" | "flight" | "ferry";
  operator: string;
  service: string | null;
  fromStation: string | null;
  toStation: string | null;
  departures: string | null;
  minutes: number | null;
  /** Both null: nobody knows the fare. Max null: a "from" fare. */
  fareMin: number | null;
  fareMax: number | null;
  bookUrl: string | null;
  bookPhone: string | null;
  checkedOn: string | null;
  notes: string | null;
}

export interface TripPlace {
  slug: string;
  name: string;
  region: string;
  town: string | null;
  gatewayTown: string;
  lastLeg: string | null;
  lat: number | null;
  lng: number | null;
  roadKmFromAccra: number | null;
  blurb: string | null;
  highlights: string[];
  bestTime: string | null;
  image: string | null;
  /** "Photo: author, licence, Wikimedia Commons": shown with the photo, as the licence asks. */
  imageCredit: string | null;
  routes: TripPlaceRoute[];
}

let placesCache: Promise<TripPlace[]> | null = null;

/**
 * Where a trip can go, researched and kept in the admin (0101). Empty until
 * the migration has run, and on any failure: Trips then shows its samples.
 * Asked once per launch; a failed ask is tried again next time.
 */
export function fetchTripPlaces(): Promise<TripPlace[]> {
  if (!BASE) return Promise.resolve([]);
  placesCache ??= fetch(`${BASE}/api/trips`)
    .then((res) => (res.ok ? res.json() : { destinations: [] }))
    .then((json: { destinations?: TripPlace[] }) => json.destinations ?? [])
    .catch(() => [] as TripPlace[])
    .then((list) => {
      if (!list.length) placesCache = null;
      return list;
    });
  return placesCache;
}

/* ── a whole trip (the server's src/lib/trip.ts) ─────────────────────── */

export type TripComfort = "easy" | "mid" | "treat";
export type TripTravel = "any" | "bus" | "trotro" | "car" | "flight" | "ferry";

export interface TripInputs {
  to: string;
  from?: string;
  arrive: string;
  nights: number;
  partySize: number;
  comfort: TripComfort;
  travel: TripTravel;
  vibes?: string[];
}

/** Null max: a "from" figure, where only the lowest is known. */
export interface TripRange {
  min: number;
  max: number | null;
}

export interface TripWay {
  id: string;
  mode: TripPlaceRoute["mode"];
  operator: string;
  service: string | null;
  from: string;
  to: string;
  departures: string | null;
  minutes: number | null;
  fromStation: string | null;
  toStation: string | null;
  bookUrl: string | null;
  bookPhone: string | null;
  checkedOn: string | null;
  notes: string | null;
  perVehicle: boolean;
  /** For the whole party. Null when nobody knows the fare. */
  oneWay: TripRange | null;
  return: TripRange | null;
}

export interface TripStay {
  id: string;
  name: string;
  kind: string | null;
  town: string | null;
  image: string | null;
  phone: string | null;
  whatsapp: string | null;
  bookingUrl: string | null;
  lat: number | null;
  lng: number | null;
  checkIn: string | null;
  checkOut: string | null;
  room: { name: string; sleeps: number; nightly: number; breakfast: boolean } | null;
  rooms: number;
  total: number | null;
  ratesCheckedOn: string | null;
}

/** A day out to a destination too small to stay in yet, from the town you stay in (13 Nov 2026). */
export interface TripDayTrip {
  slug: string;
  name: string;
  from: string;
  km: number;
  minutes: number;
  lastLeg: string | null;
  places: TripSight[];
  fees: number;
  feesComplete: boolean;
}

export interface TripPart {
  label: string;
  startTime: string;
  hours: number;
  itinerary: Itinerary | null;
  note: string | null;
  dayTrip?: TripDayTrip | null;
}

export interface TripSight {
  id: string;
  name: string;
  type: string;
  description: string | null;
  image: string | null;
  mapsUrl: string | null;
  /** A head; 0 is free, null is not on record. */
  fee: number | null;
  chargesNote: string | null;
}

export interface Trip {
  destination: {
    slug: string;
    name: string;
    region: string;
    town: string | null;
    gatewayTown: string;
    lastLeg: string | null;
    image: string | null;
    imageCredit: string | null;
    blurb: string | null;
    highlights: string[];
    /** Where you stay when it's a day trip from a nearby town. */
    stayIn?: { slug: string; name: string; km: number } | null;
  };
  inputs: TripInputs;
  leave: string;
  ways: TripWay[];
  chosenWay: string | null;
  stays: TripStay[];
  askForRates: Pick<TripStay, "id" | "name" | "phone" | "whatsapp" | "bookingUrl">[];
  days: { date: string; label: string; parts: TripPart[] }[];
  sights: TripSight[];
  totals: { travel: TripRange | null; stay: number | null; days: number; total: TripRange; complete: boolean };
  /** What the trip could not do, said plainly: no fare, no stay, too few priced places. */
  gaps: string[];
  ready: boolean;
}

export type TripResponse =
  | { status: "ok"; trip: Trip }
  | { status: "error"; message: string }
  /** The free trip this month is used: offer Pro (the server's /api/trip/generate). */
  | { status: "limit"; message: string };

/** Build a trip: the ways there, stays, each day planned, and the total. */
export async function generateTrip(inputs: TripInputs): Promise<TripResponse> {
  if (!BASE) return { status: "error", message: "The app isn't connected to the planner." };
  try {
    return await postJson<TripResponse>("/api/trip/generate", { ...inputs, visitor: await isVisitor() }, await whoIsAsking());
  } catch {
    return { status: "error", message: "We couldn't reach the planner. Check your connection and try again." };
  }
}

/**
 * The free week of Pro offered after a first plan (0119, owner 6 Dec 2026).
 * Whether this account can still start it, and starting it.
 */
export async function trialAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/api/pro/trial`, { headers: await whoIsAsking() });
    return Boolean(((await res.json()) as { available?: boolean }).available);
  } catch {
    return false;
  }
}

export async function startTrial(): Promise<{ ok: boolean; message?: string }> {
  try {
    return await postJson<{ ok: boolean; message?: string }>("/api/pro/trial", {}, await whoIsAsking());
  } catch {
    return { ok: false, message: "That didn't work. Check your connection and try again." };
  }
}

/** Venue reviews and "Would you go back?" (0120; the server's /api/reviews). */
export type VenueReview = {
  id: string;
  author: string;
  body: string;
  priceRight: "yes" | "higher" | "lower" | null;
  ups: number;
  downs: number;
  at: string;
  visited: boolean;
  mine: boolean;
  myReact: number;
};
export type VenueReviews = { score: { percent: number; votes: number } | null; myVote: boolean | null; reviews: VenueReview[] };

export async function fetchVenueReviews(venueId: string): Promise<VenueReviews | null> {
  try {
    const res = await fetch(`${BASE}/api/reviews?venueId=${venueId}`, { headers: await whoIsAsking() });
    return res.ok ? ((await res.json()) as VenueReviews) : null;
  } catch {
    return null;
  }
}

export type ReviewAction =
  | { action: "vote"; venueId: string; wouldReturn: boolean }
  | { action: "review"; venueId: string; body: string; priceRight?: "yes" | "higher" | "lower" | null; planSlug?: string }
  | { action: "react"; reviewId: string; value: 1 | -1 | 0 }
  | { action: "report"; reviewId: string; reason?: string }
  | { action: "block"; reviewId: string }
  | { action: "delete"; reviewId: string };

export async function reviewAction(body: ReviewAction): Promise<{ ok: boolean; message?: string; held?: boolean; score?: VenueReviews["score"] }> {
  try {
    return await postJson("/api/reviews", body, await whoIsAsking());
  } catch {
    return { ok: false, message: "That didn't send. Check your connection and try again." };
  }
}
