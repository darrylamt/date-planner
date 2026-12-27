import { AreasManager, type AreaRow } from "@/components/admin/AreasManager";
import { adminDataClient } from "@/lib/adminAuth";
import { medianPins } from "@/lib/areaCentroids";
import { isPlannable, pricedMenus, type PlannableFacts } from "@/lib/coverage";
import { fetchAllRows } from "@/lib/fetchAll";
import { CITY_CENTRES } from "@/lib/neighbourhoods";
import { SITE_URL } from "@/lib/site";
import { haversineKm } from "@/lib/transport";

export const dynamic = "force-dynamic";

/** Further than this from the middle of its town, nobody there thinks of it as part of it. */
const FAR_KM = 45;

interface Place extends PlannableFacts {
  name: string;
  area_id: string;
  lat: number | null;
  lng: number | null;
  is_active: boolean;
}

/** The areas the app is offering this minute: its own list, asked the way it asks. Null when there is no answer in time. */
async function offeredNow(): Promise<Set<string> | null> {
  const res = await fetch(`${SITE_URL}/api/areas`, { cache: "no-store", signal: AbortSignal.timeout(1500) }).catch(() => null);
  const said = res?.ok ? ((await res.json().catch(() => null)) as { areas?: { id: string }[] } | null) : null;
  return said?.areas ? new Set(said.areas.map((a) => a.id)) : null;
}

const round = (at: { lat: number; lng: number }): [number, number] => [Math.round(at.lat * 1e4) / 1e4, Math.round(at.lng * 1e4) / 1e4];

/**
 * The neighbourhoods, what is in each, and whether the app shows it. The
 * planner groups stops by area, so one holding two places makes a thin
 * evening however good those two are.
 */
export default async function AdminAreasPage() {
  const db = await adminDataClient();
  const [areas, places, covers, hasMenu, offered] = await Promise.all([
    fetchAllRows<{ id: string; name: string; city: string | null }>((a, b) => db.from("areas").select("id, name, city").order("name").order("id").range(a, b)),
    fetchAllRows<Place>((a, b) =>
      db
        .from("venues")
        .select("id, name, type, area_id, lat, lng, is_active, is_free, price_source, avg_cost_per_person_ghs, menu_shared_from, entry_fee_ghs")
        .order("name")
        .order("id")
        .range(a, b)
    ),
    fetchAllRows<{ venue_id: string }>((a, b) => db.from("venue_schedules").select("venue_id").not("cover_ghs", "is", null).order("id").range(a, b)),
    pricedMenus(db),
    offeredNow(),
  ]);
  const byDoor = new Set(covers.map((c) => c.venue_id));
  const middles = medianPins(places);

  const rows = new Map<string, AreaRow>(
    areas.map((a) => {
      const town = a.city || "Accra";
      const [middle, centre] = [middles.get(a.id), CITY_CENTRES[town]];
      const away = middle && centre ? haversineKm(middle, centre) : 0;
      return [a.id, { id: a.id, name: a.name, town, places: [], usable: 0, at: middle ? round(middle) : null, far: away > FAR_KM ? Math.round(away) : null, offered: offered ? offered.has(a.id) : null }];
    })
  );
  for (const p of places) {
    const area = rows.get(p.area_id);
    if (!area) continue;
    // Somewhere to sleep is never a stop on an outing: Trips uses it.
    const state = p.type === "stay" ? "stay" : !p.is_active ? "off" : isPlannable(p, hasMenu, byDoor) ? "ready" : "price";
    if (state === "ready") area.usable++;
    area.places.push({ id: p.id, name: p.name, type: p.type, state, at: p.lat != null && p.lng != null ? round({ lat: Number(p.lat), lng: Number(p.lng) }) : null });
  }

  return <AreasManager rows={[...rows.values()].sort((a, b) => b.places.length - a.places.length)} />;
}
