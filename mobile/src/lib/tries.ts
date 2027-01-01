import { supabase } from "./supabase";
import { DEFAULT_CITY, DEFAULT_NEAR_KM, focusesOf, wellnessAllowed } from "./planConstants";
import { fetchRoundPlace } from "./roundPlace";
import type { PlanInputs } from "./types";

/*
 * What the building screen shows while a plan is made (owner, 27 Dec 2026): real places from the person's own areas,
 * and what each stop is likely to be. Only for looking at. The planner makes its own choice on the server and knows
 * nothing of this, so nothing here can change a plan, and a failed read only leaves the screen a little plainer.
 */

export type Role = "meal" | "cafe" | "dessert" | "lounge" | "activity" | "spa" | "event";

/** The kinds of place each could be. */
export const ROLE_TYPES: Record<Role, string[]> = {
  meal: ["restaurant"],
  cafe: ["cafe"],
  dessert: ["dessert", "cafe"],
  lounge: ["lounge"],
  activity: ["activity", "outdoor"],
  spa: ["wellness"],
  event: ["event"],
};

/** What a stop is for, before there is a place for it. The rest are for a phone that could not read the places. */
export const ROLE_SAYS: Record<Role, string[]> = {
  meal: ["Somewhere to eat", "A good table", "Something you'll like"],
  cafe: ["Somewhere for coffee", "Something baked", "A slow start"],
  dessert: ["Something sweet", "Ice cream, maybe", "Cake, maybe"],
  lounge: ["Somewhere for a drink", "Good music", "Somewhere to sit late"],
  activity: ["Something to do", "Something fun", "Somewhere new"],
  spa: ["Time at a spa"],
  event: ["Something that's on", "A show, maybe", "Live music, maybe"],
};

/**
 * What each stop is likely to be, in the planner's own order for the time of day and the focus (stopCountFor and
 * roleSequence in the website's planner.ts). A guess: the plan that comes back is what counts.
 */
export function rolesFor(inputs: PlanInputs): Role[] {
  const h = inputs.hours;
  if (inputs.eventNight) return Array.from({ length: Math.max(2, Math.min(5, inputs.stops || Math.round(h / 1.75))) }, (): Role => "event");
  const focus = focusesOf(inputs);
  const vibe = (v: string) => inputs.vibes.some((x) => x.toLowerCase() === v);
  // "Club hopping" is two bars at least, "dancing" one, whatever else is planned.
  const bars = vibe("club hopping") ? 2 : vibe("dancing") ? 1 : 0;
  const crawl = (focus.length > 0 && focus.every((f) => f === "drinks" || f === "activities")) || bars >= 2;
  const n = inputs.stops || (crawl ? (h <= 2 ? 2 : h <= 4 ? 4 : h <= 6 ? 5 : 6) : h <= 4 ? 2 : h <= 7 ? 3 : 4);
  // A meeting is held in the kind of place they named.
  if (inputs.occasion === "business_meeting") {
    const held: Record<string, Role> = { cafe: "cafe", lounge: "lounge", restaurant: "meal" };
    return Array.from({ length: n }, (): Role => held[inputs.occasionDetail?.setting ?? "cafe"] ?? "cafe");
  }

  let out: Role[];
  if (focus.length) {
    const of: Record<string, Role[]> = { food: ["meal", "dessert", "cafe"], drinks: ["lounge"], activities: ["activity"] };
    out = Array.from({ length: n }, (_, i) => {
      const roles = of[focus[i % focus.length]] ?? ["meal"];
      return roles[Math.floor(i / focus.length) % roles.length];
    });
  } else {
    const hour = Number(inputs.startTime.slice(0, 2));
    const day: Role[] =
      hour < 11
        ? ["cafe", "activity", "meal", "dessert", "activity", "lounge"]
        : hour < 15
          ? ["meal", "activity", "dessert", "lounge", "activity", "cafe"]
          : hour < 17
            ? ["activity", "meal", "lounge", "dessert", "lounge", "activity"]
            : ["meal", "activity", "lounge", "dessert", "lounge", "activity"];
    out = Array.from({ length: n }, (_, i) => day[i % day.length]);
  }
  let need = bars - out.filter((r) => r === "lounge").length;
  for (let i = out.length - 1; i >= 0 && need > 0; i--) {
    if (out[i] === "lounge") continue;
    out[i] = "lounge";
    need--;
  }
  // The spa comes first, where there can be one: a treatment is the thing to be on time for.
  if (inputs.wellness && wellnessAllowed(inputs)) out = (["spa", ...out] as Role[]).slice(0, Math.max(1, out.length));
  return noBars(inputs) ? out.map((r) => (r === "lounge" ? "cafe" : r)) : out;
}

/** The planner keeps bars out of a family day, and out of a meeting unless they chose a lounge for it. */
const noBars = (i: PlanInputs) => i.occasion === "family_day" || (i.occasion === "business_meeting" && i.occasionDetail?.setting !== "lounge");

/** Somewhere (or something on) the plan could use. */
export interface TryPlace {
  id: string;
  name: string;
  /** "Restaurant · Osu". */
  sub: string;
  type: string;
  lat: number | null;
  lng: number | null;
}

/** The film they are planning round, as the questions know it. */
export interface FilmPick {
  title: string;
  cinema: string | null;
  /** "19:00". */
  time: string;
  venueId: string | null;
}

export interface Tries {
  places: TryPlace[];
  /** How many there are altogether, for saying so; null when that is not known. */
  total: number | null;
  /** What the plan is being built round, the film, the event or the place they chose: it has its place already. */
  picked: { name: string; sub: string; time: string | null; lat: number | null; lng: number | null; /** A place: which of the stops it is likely to be. */ role?: Role } | null;
}

/** The stop a place of each kind is, when the plan is built round it. */
const ROLE_OF: Record<string, Role> = { restaurant: "meal", cafe: "cafe", dessert: "dessert", lounge: "lounge", activity: "activity", outdoor: "activity", wellness: "spa" };

const KIND: Record<string, string> = {
  restaurant: "Restaurant",
  cafe: "Café",
  dessert: "Dessert",
  lounge: "Bar and lounge",
  activity: "Activity",
  outdoor: "Outdoors",
  wellness: "Spa",
};

type VenueRow = { id: string; name: string; type: string; lat: number | null; lng: number | null; areas: { name: string } | null };
type EventRow = {
  id: string;
  title: string;
  start_time: string | null;
  venues: { name: string; lat: number | null; lng: number | null; areas?: { name: string; city: string | null } | null } | null;
};

const NONE = { places: [] as TryPlace[], total: null };

/** Up to sixty of the places in the areas they chose, near them, or across the city: about ten kilobytes. */
async function placesFor(inputs: PlanInputs): Promise<Pick<Tries, "places" | "total">> {
  const types = ["restaurant", "cafe", "dessert", "activity", "outdoor", ...(noBars(inputs) ? [] : ["lounge"]), ...(inputs.wellness ? ["wellness"] : [])];
  const read = () =>
    supabase
      .from("venues")
      .select("id, name, type, lat, lng, areas!inner(name, city)", { count: "exact" })
      .eq("is_active", true)
      .in("type", types)
      .not("lat", "is", null)
      // Not the same sixty every time.
      .order(Math.random() < 0.5 ? "id" : "name", { ascending: Math.random() < 0.5 })
      .limit(60);
  const within = (at: { lat: number; lng: number }, km: number) =>
    read()
      .gte("lat", at.lat - km / 111)
      .lte("lat", at.lat + km / 111)
      .gte("lng", at.lng - km / 111)
      .lte("lng", at.lng + km / 111);

  const picked = !inputs.surpriseMe && !inputs.near && inputs.areaIds.length > 0;
  const { data, count, error } = await (inputs.near
    ? within(inputs.near, inputs.radiusKm || DEFAULT_NEAR_KM)
    : picked
      ? read().in("area_id", inputs.areaIds)
      : read().eq("areas.city", inputs.city || DEFAULT_CITY));
  if (error) return NONE;
  // The one it is built round is on the screen already, standing still.
  let rows = ((data ?? []) as unknown as VenueRow[]).filter((r) => r.id !== inputs.venueId);
  // A small area: what is round it too, as the planner reaches past it.
  if (picked && rows.length > 0 && rows.length < 10) {
    const mid = (f: (r: VenueRow) => number | null) => rows.reduce((t, r) => t + Number(f(r) ?? 0), 0) / rows.length;
    const more = await within({ lat: mid((r) => r.lat), lng: mid((r) => r.lng) }, 2.5);
    if (more.data && more.data.length > rows.length) rows = more.data as unknown as VenueRow[];
  }
  return {
    places: rows.map((r) => ({ id: r.id, name: r.name, type: r.type, sub: [KIND[r.type], r.areas?.name].filter(Boolean).join(" · "), lat: r.lat, lng: r.lng })),
    total: count ?? null,
  };
}

/** A night of only events: what is on that day in their city. */
async function eventsFor(inputs: PlanInputs): Promise<Pick<Tries, "places" | "total">> {
  const { data, error } = await supabase
    .from("events")
    .select("id, title, start_time, venues(name, lat, lng, areas(name, city))")
    .eq("is_active", true)
    .eq("event_date", inputs.date)
    .limit(60);
  if (error) return NONE;
  const city = inputs.city || DEFAULT_CITY;
  const rows = ((data ?? []) as unknown as EventRow[]).filter((e) => (e.venues?.areas?.city || DEFAULT_CITY) === city);
  return {
    places: rows.map((e) => ({ id: e.id, name: e.title, type: "event", sub: e.venues?.name ?? "Event", lat: e.venues?.lat ?? null, lng: e.venues?.lng ?? null })),
    total: rows.length,
  };
}

/** The film, the event or the place they are planning round, and where it is. */
async function pickedFor(inputs: PlanInputs, film: FilmPick | null): Promise<Tries["picked"]> {
  if (film) {
    const at = film.venueId ? (await supabase.from("venues").select("lat, lng").eq("id", film.venueId).maybeSingle()).data : null;
    return { name: film.title, sub: ["Film", film.cinema].filter(Boolean).join(" · "), time: film.time, lat: at?.lat ?? null, lng: at?.lng ?? null };
  }
  if (!inputs.eventId && inputs.venueId) {
    const p = await fetchRoundPlace(inputs.venueId);
    return p ? { name: p.name, sub: [KIND[p.type], p.area].filter(Boolean).join(" · "), time: null, lat: p.lat, lng: p.lng, role: ROLE_OF[p.type] ?? "activity" } : null;
  }
  if (!inputs.eventId) return null;
  const { data } = await supabase.from("events").select("id, title, start_time, venues(name, lat, lng)").eq("id", inputs.eventId).maybeSingle();
  const e = data as unknown as EventRow | null;
  return e ? { name: e.title, sub: e.venues?.name ?? "Event", time: e.start_time, lat: e.venues?.lat ?? null, lng: e.venues?.lng ?? null } : null;
}

/** Everything the building screen shows. Never throws: what could not be read is simply not there. */
export async function fetchTries(inputs: PlanInputs, film: FilmPick | null): Promise<Tries> {
  const [found, picked] = await Promise.all([
    (inputs.eventNight ? eventsFor(inputs) : placesFor(inputs)).catch(() => NONE),
    pickedFor(inputs, film).catch(() => null),
  ]);
  return { ...found, picked };
}
