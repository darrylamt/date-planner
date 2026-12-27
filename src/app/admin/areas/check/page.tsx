import { PinCheck, type PinRow } from "@/components/admin/PinCheck";
import { adminDataClient } from "@/lib/adminAuth";
import { medianPins } from "@/lib/areaCentroids";
import { fetchAllRows } from "@/lib/fetchAll";
import { haversineKm } from "@/lib/transport";

export const dynamic = "force-dynamic";

/** Further than this from the middle of its area, a place is filed wrong or pinned wrong. */
const FAR_KM = 8;
/** An area nearer than this to a pin is offered to move it to. */
const NEAR_KM = 5;

interface Place {
  id: string;
  name: string;
  type: string;
  area_id: string;
  lat: number | null;
  lng: number | null;
  is_active: boolean;
}

/**
 * Places whose map pin is far from their area (owner, 8 Dec 2026: Google's
 * address once filed an Accra place under Senchi), and the ones with no pin
 * at all, which no list showed. Stays are here too: Trips uses their area.
 */
export default async function MapPinsPage() {
  const db = await adminDataClient();
  const [areas, places] = await Promise.all([
    fetchAllRows<{ id: string; name: string; city: string | null }>((a, b) => db.from("areas").select("id, name, city").order("id").range(a, b)),
    fetchAllRows<Place>((a, b) => db.from("venues").select("id, name, type, area_id, lat, lng, is_active").order("name").order("id").range(a, b)),
  ]);
  const named = new Map(areas.map((a) => [a.id, { id: a.id, name: a.name, town: a.city || "Accra" }]));
  const middles = medianPins(places);

  const rows: PinRow[] = [];
  for (const p of places) {
    const area = named.get(p.area_id);
    if (!area) continue;
    const row = { id: p.id, name: p.name, type: p.type, area: area.name, town: area.town, off: !p.is_active };
    if (p.lat == null || p.lng == null) {
      // A closed place needs no pin.
      if (p.is_active) rows.push({ ...row, pin: null, away: null, near: [] });
      continue;
    }
    const pin = { lat: Number(p.lat), lng: Number(p.lng) };
    const away = haversineKm(pin, middles.get(p.area_id)!);
    if (away <= FAR_KM) continue;
    const near = [...middles]
      .filter(([id]) => id !== p.area_id)
      .map(([id, middle]) => ({ ...named.get(id)!, km: haversineKm(pin, middle) }))
      .filter((a) => a.id && a.km < NEAR_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, 2);
    rows.push({ ...row, pin: [pin.lat, pin.lng], away: Math.round(away), near: near.map((a) => ({ ...a, km: Math.round(a.km * 10) / 10 })) });
  }
  rows.sort((a, b) => (b.away ?? 0) - (a.away ?? 0));

  return <PinCheck rows={rows} areas={[...named.values()].sort((a, b) => a.name.localeCompare(b.name))} />;
}
