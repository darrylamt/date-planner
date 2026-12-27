import { unstable_cache } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { fetchAllRows } from "./fetchAll";
import { haversineKm } from "./transport";

/** 500 m: as far as somebody will walk from a stop without being told to. */
const NEAR_KM = 0.5;
/** Squares of about a kilometre, so each stop is measured against its neighbours and not the whole city. */
const SQUARE = 0.01;

/**
 * For every mapped line, how many stops it has and how many of our places are
 * within 500 m of one: which lines are worth checking first. A line through
 * three streets of our restaurants matters more than one out to a suburb we
 * hold nothing in.
 *
 * Kept for a day. It takes thirteen thousand rows to work out, neither the
 * map nor the places move much, and Trotros used to read all of them again
 * every time it was opened (27 Dec 2026).
 */
export const lineCounts = unstable_cache(
  async (): Promise<Record<string, [stops: number, near: number]>> => {
    const db = createServiceClient();
    const [stops, lineStops, venues] = await Promise.all([
      fetchAllRows<{ id: string; lat: number; lng: number }>((a, b) => db.from("trotro_stops").select("id, lat, lng").order("id").range(a, b), 1000, 5),
      fetchAllRows<{ line_id: string; stop_id: string }>((a, b) => db.from("trotro_line_stops").select("line_id, stop_id").order("line_id").order("seq").range(a, b), 1000, 5),
      fetchAllRows<{ id: string; lat: number; lng: number }>((a, b) => db.from("venues").select("id, lat, lng").eq("is_active", true).not("lat", "is", null).not("lng", "is", null).order("id").range(a, b)),
    ]);

    const squares = new Map<string, { id: string; lat: number; lng: number }[]>();
    const square = (lat: number, lng: number) => [Math.floor(lat / SQUARE), Math.floor(lng / SQUARE)] as const;
    for (const v of venues) {
      const at = { id: v.id, lat: Number(v.lat), lng: Number(v.lng) };
      const key = square(at.lat, at.lng).join(":");
      squares.set(key, [...(squares.get(key) ?? []), at]);
    }
    const nearStop = new Map<string, string[]>();
    for (const s of stops) {
      const at = { lat: Number(s.lat), lng: Number(s.lng) };
      const [row, col] = square(at.lat, at.lng);
      const near: string[] = [];
      for (let i = row - 1; i <= row + 1; i++) for (let j = col - 1; j <= col + 1; j++) for (const v of squares.get(`${i}:${j}`) ?? []) if (haversineKm(at, v) <= NEAR_KM) near.push(v.id);
      if (near.length) nearStop.set(s.id, near);
    }

    const lines = new Map<string, { stops: number; near: Set<string> }>();
    for (const ls of lineStops) {
      const line = lines.get(ls.line_id) ?? { stops: 0, near: new Set<string>() };
      line.stops++;
      for (const v of nearStop.get(ls.stop_id) ?? []) line.near.add(v);
      lines.set(ls.line_id, line);
    }
    return Object.fromEntries([...lines].map(([id, l]) => [id, [l.stops, l.near.size]]));
  },
  ["trotro-line-counts-1"],
  { revalidate: 86_400 }
);
