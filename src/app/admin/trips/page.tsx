import { DestinationList, type DestinationLine } from "@/components/admin/DestinationList";
import { WhereToLook } from "@/components/admin/WhereToLook";
import { NeedsMigration } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { haversineKm } from "@/lib/transport";
import { DAY_TRIP_KM, missingFor, routesTo, type Destination, type IntercityRoute } from "@/lib/trips";

export const dynamic = "force-dynamic";

interface Point {
  lat: number | null;
  lng: number | null;
}
interface StayPoint extends Point {
  stay_rooms: { price_per_night_ghs: number | null; is_active: boolean }[];
}
type Place = Pick<Destination, "slug" | "name" | "region" | "town" | "gateway_town" | "lat" | "lng" | "radius_km" | "hero_image" | "is_active">;
type Way = Pick<IntercityRoute, "from_town" | "to_town" | "both_ways" | "fare_min_ghs" | "fare_max_ghs">;

/** Wikimedia keeps the same photo in a few set widths: a list needs the smallest, not the one the app shows across the screen. */
const small = (url: string | null) => url?.replace(/\/(1280|960)px-/, "/250px-") ?? null;

/** Every destination, with what it has and what it still needs before a trip there can be planned (0101). */
export default async function AdminTripsPage() {
  const db = await adminDataClient(["stays"]);
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [dest, routes, venues, stays, demand] = await Promise.all([
    db.from("destinations").select("slug, name, region, town, gateway_town, lat, lng, radius_km, hero_image, is_active").order("sort").order("name"),
    db.from("intercity_routes").select("from_town, to_town, both_ways, fare_min_ghs, fare_max_ghs").eq("is_active", true),
    fetchAllRows<Point>((a, b) => db.from("venues").select("lat, lng").eq("is_active", true).neq("type", "stay").order("id").range(a, b), 1000, 2),
    fetchAllRows<StayPoint>((a, b) => db.from("venues").select("lat, lng, stay_rooms(price_per_night_ghs, is_active)").eq("type", "stay").eq("is_active", true).order("id").range(a, b)),
    // Where people asked to go (0102); none before that has run.
    db.from("trip_demand").select("destination").gte("created_at", since).limit(5000),
  ]);
  if (dest.error || routes.error) return <NeedsMigration file="0101_trips.sql" />;

  const asked = new Map<string, number>();
  for (const r of (demand.data ?? []) as { destination: string }[]) asked.set(r.destination, (asked.get(r.destination) ?? 0) + 1);

  const allRoutes = (routes.data ?? []) as Way[];
  const near = (d: Place, p: Point) =>
    d.lat != null && d.lng != null && p.lat != null && p.lng != null && haversineKm({ lat: d.lat, lng: d.lng }, { lat: Number(p.lat), lng: Number(p.lng) }) <= Number(d.radius_km);

  const lines = ((dest.data ?? []) as Place[]).map((d) => {
    const here = stays.filter((s) => near(d, s));
    const ways = routesTo(d, allRoutes as IntercityRoute[]);
    const counts = {
      stays: here.length,
      priced: here.filter((s) => s.stay_rooms.some((r) => r.is_active && r.price_per_night_ghs != null)).length,
      ways: ways.length,
      fares: ways.filter((r) => r.fare_min_ghs != null || r.fare_max_ghs != null).length,
      places: venues.filter((v) => near(d, v)).length,
    };
    const line: DestinationLine = {
      slug: d.slug,
      name: d.name,
      region: d.region,
      photo: small(d.hero_image),
      off: !d.is_active,
      ...counts,
      missing: missingFor({ pricedStays: counts.priced, routes: counts.ways, venues: counts.places }),
      dayTrip: null,
      asked: asked.get(d.slug) ?? 0,
    };
    return { d, line };
  });

  // One not ready on its own is planned as a day trip from the nearest ready one within reach (trip.ts).
  const ready = lines.filter(({ d, line }) => d.is_active && !line.missing.length && d.lat != null && d.lng != null);
  for (const { d, line } of lines) {
    if (!line.missing.length || d.lat == null || d.lng == null) continue;
    const from = { lat: Number(d.lat), lng: Number(d.lng) };
    const base = ready
      .map((x) => ({ from: x.d.name, km: haversineKm(from, { lat: Number(x.d.lat), lng: Number(x.d.lng) }) }))
      .filter((x) => x.km <= DAY_TRIP_KM)
      .sort((a, b) => a.km - b.km)[0];
    if (base) line.dayTrip = { from: base.from, km: Math.round(base.km) };
  }

  return (
    <>
      <DestinationList lines={lines.map((l) => l.line)} />
      <WhereToLook
        sources={[
          { name: "Ghana Tourism Authority", href: "https://visitghana.com/", note: "What there is to do, by region. The entry fees online are old: ring and ask." },
          { name: "Wikimedia Commons", href: "https://commons.wikimedia.org/w/index.php?search=Ghana+waterfall&title=Special:MediaSearch&type=image", note: "Photos that are free to use with the author and licence beside them." },
          { name: "OpenStreetMap", href: "https://www.openstreetmap.org/", note: "Pins for waterfalls and villages Wikipedia doesn't place." },
          { name: "OSRM", href: "https://project-osrm.org/", note: "Kilometres by road. Its times leave out traffic and stops." },
        ]}
      />
    </>
  );
}
