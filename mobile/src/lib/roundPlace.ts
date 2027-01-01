import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { isOpenThroughout, parsePeriods, weekInWords, weekdayOf, type OpeningPeriod } from "./hours";

/*
 * The place a plan is being built round ("Plan around it" on its page, owner,
 * 1 Jan 2027), as the questions need it: what it is called, where it is, and
 * when it is open. The planner reads it again for itself (PlanInputs.venueId).
 */
export interface RoundPlace {
  id: string;
  name: string;
  type: string;
  areaId: string | null;
  area: string | null;
  city: string | null;
  photo: string | null;
  lat: number | null;
  lng: number | null;
  hours: OpeningPeriod[] | null;
}

const kept = new Map<string, RoundPlace>();

/** Its page has just read all of this, so the questions open with it there. */
export const keepRoundPlace = (p: RoundPlace): void => void kept.set(p.id, p);

export async function fetchRoundPlace(id: string): Promise<RoundPlace | null> {
  const have = kept.get(id);
  if (have) return have;
  const { data, error } = await supabase.from("venues").select("id, name, type, area_id, image_url, lat, lng, opening_periods, areas(name, city)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const v = data as unknown as { id: string; name: string; type: string; area_id: string | null; image_url: string | null; lat: number | null; lng: number | null; opening_periods: unknown; areas: { name: string; city: string | null } | null };
  const place: RoundPlace = {
    id: v.id,
    name: v.name,
    type: v.type,
    areaId: v.area_id,
    area: v.areas?.name ?? null,
    city: v.areas?.city ?? null,
    photo: v.image_url,
    lat: v.lat == null ? null : Number(v.lat),
    lng: v.lng == null ? null : Number(v.lng),
    hours: parsePeriods(v.opening_periods),
  };
  keepRoundPlace(place);
  return place;
}

/** Null until it is read, and for good when it cannot be: the plan is still built round it. */
export function useRoundPlace(id: string | undefined): RoundPlace | null {
  const [read, setRead] = useState<RoundPlace | null>(null);
  useEffect(() => {
    if (!id || kept.has(id)) return;
    let on = true;
    fetchRoundPlace(id).then(
      (p) => on && setRead(p),
      () => undefined
    );
    return () => {
      on = false;
    };
  }, [id]);
  if (!id) return null;
  return kept.get(id) ?? (read?.id === id ? read : null);
}

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clockOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** The days and times the questions offer (planConstants.ts). */
const EARLIEST = 9 * 60;
const LATEST = 21 * 60;

function dayAfter(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Where the day and the time start, until they say otherwise: the usual
 * evening when the place is open for it, and otherwise the nearest it is. A
 * bar comes after dinner, so it may open an hour and a half into the outing;
 * a café or a beach that shuts at six is an afternoon.
 */
export function whenOpen(place: Pick<RoundPlace, "type" | "hours">, date: string, startTime: string): { date: string; startTime: string } {
  if (!place.hours) return { date, startTime };
  const bar = place.type === "lounge";
  const usual = minutesOf(startTime);
  const starts: number[] = [];
  for (let m = usual; bar ? m <= LATEST : m >= EARLIEST; m += bar ? 30 : -30) starts.push(m);
  for (let days = 0; days < 7; days++) {
    const on = dayAfter(date, days);
    const weekday = weekdayOf(on);
    if (weekday === null) break;
    const at = starts.find((m) => isOpenThroughout(place.hours, weekday, m + (bar ? 90 : 0), 90));
    if (at != null) return { date: on, startTime: clockOf(at) };
  }
  return { date, startTime };
}

const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** "Kukun is open 8 AM to 10 PM on Saturdays.", or that it is shut. Nothing when nobody knows, or it never shuts. */
export function openThatDay(place: RoundPlace | null, date: string): { says: string; shut: boolean } | null {
  const weekday = weekdayOf(date);
  if (!place?.hours || weekday === null) return null;
  const hours = weekInWords(place.hours).find((d) => d.weekday === weekday)?.hours;
  if (!hours || hours === "Day and night") return null;
  const shut = hours === "Closed";
  return { shut, says: shut ? `${place.name} is closed on ${WEEKDAYS[weekday]}.` : `${place.name} is open ${hours.charAt(0).toLowerCase() + hours.slice(1)} on ${WEEKDAYS[weekday]}.` };
}
