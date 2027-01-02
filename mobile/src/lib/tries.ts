import { fetchPhotoCredit } from "./data";
import { time12 } from "./format";
import { withoutBranch } from "./nameFit";
import { supabase } from "./supabase";
import { DEFAULT_CITY, DEFAULT_NEAR_KM, focusesOf, wellnessAllowed } from "./planConstants";
import { fetchRoundPlace } from "./roundPlace";
import { clockSays } from "./stopFacts";
import type { PlanInputs } from "./types";

/*
 * What goes by while a plan is made (PlanBuilding.tsx): real places from the person's own areas, and what each stop is
 * likely to be. Only for looking at. The planner makes its own choice on the server and knows nothing of this, so
 * nothing here can change a plan, and a failed read only leaves the screen a little plainer.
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
  /** "Restaurant in Osu", or where an event is. */
  where: string;
  type: string;
  picture: string | null;
  /** Who took it, when its licence asks for their name on it (0105). */
  credit: string | null;
}

/** The film they are planning round, as the questions know it. */
export interface FilmPick {
  title: string;
  cinema: string | null;
  /** "19:00". */
  time: string;
  poster: string | null;
}

export interface Tries {
  places: TryPlace[];
  /** How many there are altogether, for saying so; null when that is not known. */
  total: number | null;
  /** What the plan is being built round, the film, the event or the place they chose: it has its place already. */
  picked: { name: string; where: string; time: string | null; picture: string | null; credit: string | null; /** A place: which of the stops it is likely to be. */ role?: Role } | null;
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

type VenueRow = { id: string; name: string; type: string; lat: number | null; lng: number | null; image_url: string | null; image_credit: string | null; areas: { name: string } | null };
type EventRow = {
  id: string;
  title: string;
  start_time: string | null;
  image_url: string | null;
  venues: { name: string; areas?: { name: string; city: string | null } | null } | null;
};

const NONE = { places: [] as TryPlace[], total: null };

const venueWhere = (type: string, area: string | null | undefined) => [KIND[type], area].filter(Boolean).join(" in ");
const eventWhere = (e: EventRow) => [e.venues?.name, e.venues?.areas?.name].filter(Boolean).join(", ") || "Event";

/** As the crow flies, from the middle of a city to what somebody would still call in it. */
const IN_TOWN_KM = 20;

/** A city's own places, without the ones an hour up the road that are filed under it: Aburi is, under Accra. */
function inTown(rows: VenueRow[]): VenueRow[] {
  const middle = (f: (r: VenueRow) => number | null) => rows.map((r) => Number(f(r))).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  const lat = middle((r) => r.lat);
  const lng = middle((r) => r.lng);
  const near = rows.filter((r) => Math.hypot(Number(r.lat) - lat, Number(r.lng) - lng) * 111 < IN_TOWN_KM);
  return near.length >= 10 ? near : rows;
}

/** Up to sixty of the places in the areas they chose, near them, or across the city, those with a photo first: about twenty kilobytes. */
async function placesFor(inputs: PlanInputs): Promise<Pick<Tries, "places" | "total">> {
  const types = ["restaurant", "cafe", "dessert", "activity", "outdoor", ...(noBars(inputs) ? [] : ["lounge"]), ...(inputs.wellness ? ["wellness"] : [])];
  const read = () =>
    supabase
      .from("venues")
      .select("id, name, type, lat, lng, image_url, image_credit, areas!inner(name, city)", { count: "exact" })
      .eq("is_active", true)
      .in("type", types)
      .not("lat", "is", null)
      // Not the same sixty every time.
      .order("image_url", { ascending: Math.random() < 0.5, nullsFirst: false })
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
  // The one it is built round is shown first, and once.
  let rows = ((data ?? []) as unknown as VenueRow[]).filter((r) => r.id !== inputs.venueId);
  if (!picked && !inputs.near) rows = inTown(rows);
  // A small area: what is round it too, as the planner reaches past it.
  if (picked && rows.length > 0 && rows.length < 10) {
    const mid = (f: (r: VenueRow) => number | null) => rows.reduce((t, r) => t + Number(f(r) ?? 0), 0) / rows.length;
    const more = await within({ lat: mid((r) => r.lat), lng: mid((r) => r.lng) }, 2.5);
    if (more.data && more.data.length > rows.length) rows = more.data as unknown as VenueRow[];
  }
  return {
    places: rows.map((r) => ({ id: r.id, name: withoutBranch(r.name, r.areas?.name), type: r.type, where: venueWhere(r.type, r.areas?.name), picture: r.image_url, credit: r.image_credit })),
    total: count ?? null,
  };
}

/** A night of only events: what is on that day in their city. */
async function eventsFor(inputs: PlanInputs): Promise<Pick<Tries, "places" | "total">> {
  const { data, error } = await supabase
    .from("events")
    .select("id, title, start_time, image_url, venues(name, areas(name, city))")
    .eq("is_active", true)
    .eq("event_date", inputs.date)
    .limit(60);
  if (error) return NONE;
  const city = inputs.city || DEFAULT_CITY;
  const rows = ((data ?? []) as unknown as EventRow[]).filter((e) => (e.venues?.areas?.city || DEFAULT_CITY) === city);
  return {
    places: rows.map((e) => ({ id: e.id, name: e.title, type: "event", where: eventWhere(e), picture: e.image_url, credit: null })),
    total: rows.length,
  };
}

/** The film, the event or the place they are planning round, and where it is. */
async function pickedFor(inputs: PlanInputs, film: FilmPick | null): Promise<Tries["picked"]> {
  if (film) return { name: film.title, where: film.cinema ? `Silverbird, ${film.cinema}` : "At the cinema", time: film.time, picture: film.poster, credit: null };
  if (!inputs.eventId && inputs.venueId) {
    const [p, credit] = await Promise.all([fetchRoundPlace(inputs.venueId), fetchPhotoCredit(inputs.venueId)]);
    return p ? { name: withoutBranch(p.name, p.area), where: venueWhere(p.type, p.area), time: null, picture: p.photo, credit, role: ROLE_OF[p.type] ?? "activity" } : null;
  }
  if (!inputs.eventId) return null;
  const { data } = await supabase.from("events").select("id, title, start_time, image_url, venues(name, areas(name, city))").eq("id", inputs.eventId).maybeSingle();
  const e = data as unknown as EventRow | null;
  return e ? { name: e.title, where: eventWhere(e), time: e.start_time, picture: e.image_url, credit: null } : null;
}

/** Everything that goes by. Never throws: what could not be read is simply not there. */
export async function fetchTries(inputs: PlanInputs, film: FilmPick | null): Promise<Tries> {
  const [found, picked] = await Promise.all([
    (inputs.eventNight ? eventsFor(inputs) : placesFor(inputs)).catch(() => NONE),
    pickedFor(inputs, film).catch(() => null),
  ]);
  return { ...found, picked };
}

/* ── The order they go by in ──────────────────────────────────────────── */

/** One of them, and which stop of the plan it is being tried for. */
export interface Tried {
  id: string;
  /** The stop, from one. */
  n: number;
  /** "Somewhere to eat", or when what they chose starts. */
  says: string;
  name: string;
  where: string;
  picture: string | null;
  /** An event's or a film's picture is its poster, so it is shown whole. */
  poster: boolean;
  credit: string | null;
}

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** More than is ever waited for: a minute's worth. After that they come round again. */
const MOST = 26;

/**
 * What they chose first, in its own place in the plan, and then for each of the other stops in turn somewhere that
 * could be it: one with a photo while there are any of its kind, then one without. `where` is said of a stop nothing
 * could be read for.
 */
export function dealt(inputs: PlanInputs, tries: Tries, where: string): Tried[] {
  const { picked } = tries;
  const out: Tried[] = [];
  let stops = rolesFor(inputs).map((role, i) => ({ role, n: i + 1 }));
  if (picked) {
    const roles = stops.map((s) => s.role);
    // A place they chose is the stop of its own kind, or the last that is not the meal. A film or an event is first when the outing starts with it, and second when there is time for something before it.
    const own = picked.role
      ? [roles.indexOf(picked.role), roles.reduce((last, r, i) => (r === "meal" ? last : i), -1), 0].find((i) => i >= 0)!
      : Math.min(stops.length - 1, !picked.time || minutesOf(picked.time) - minutesOf(inputs.startTime) < 60 ? 0 : 1);
    out.push({ id: "picked", n: own + 1, says: picked.time ? clockSays(time12(picked.time.slice(0, 5))) : "Your choice", name: picked.name, where: picked.where, picture: picked.picture, poster: !picked.role, credit: picked.credit });
    stops = stops.filter((_, i) => i !== own);
  }
  const left = [...tries.places].sort(() => Math.random() - 0.5);
  const take = (want: (p: TryPlace) => unknown): TryPlace | null => {
    const i = left.findIndex(want);
    return i < 0 ? null : left.splice(i, 1)[0];
  };
  for (let k = 0; stops.length && out.length < MOST; k++) {
    const { role, n } = stops[k % stops.length];
    const its = (p: TryPlace) => ROLE_TYPES[role].includes(p.type);
    // None of its kind left: others fill in, as they may in the plan, each called what it is. A spa is only ever a spa.
    const p = take((x) => its(x) && x.picture) ?? take(its) ?? (role === "spa" && left.length ? null : (take((x) => x.picture) ?? take(() => true)));
    if (!p) {
      if (role === "spa" && left.length && stops.length > 1) continue;
      break;
    }
    out.push({ id: p.id, n, says: ROLE_SAYS[its(p) ? role : (ROLE_OF[p.type] ?? "activity")][0], name: p.name, where: p.where, picture: p.picture, poster: p.type === "event", credit: p.credit });
  }
  if (out.length > (picked ? 1 : 0) || !stops.length) return out;
  // Nothing could be read: what each stop is for, and nothing that is not so.
  const most = Math.max(...stops.map((s) => ROLE_SAYS[s.role].length));
  for (let j = 0; j < most; j++) for (const { role, n } of stops) if (ROLE_SAYS[role][j]) out.push({ id: `${n}-${j}`, n, says: "", name: ROLE_SAYS[role][j], where, picture: null, poster: false, credit: null });
  return out;
}

/** What is written large and faint behind it: the kinds of thing they asked for, and where. */
export function faintWords(inputs: PlanInputs, tries: Tries | null): string[] {
  const names = [...new Set((tries?.places ?? []).map((p) => p.name))].slice(0, 16);
  const KINDS: Record<Role, string> = { meal: "Food", cafe: "Coffee", dessert: "Dessert", lounge: "Drinks", activity: "Fun", spa: "Spa", event: "Events" };
  const words = names.length >= 5 ? names : [...new Set([...(inputs.surpriseMe ? [] : inputs.areaNames.slice(0, 4)), inputs.city || DEFAULT_CITY, ...rolesFor(inputs).map((r) => KINDS[r]), ...inputs.vibes])];
  // Three words on lines that each begin three along would all begin the same.
  while (words.length < 4) words.push(...words.slice(0, 1), "Duro!");
  if (words.length % 3 === 0) words.pop();
  return words;
}
