import type { ReactNode } from "react";
import { TrotroMap, type MapLine } from "@/components/admin/TrotroMap";
import { Directions, Rentals, Rides, Stations, type AccessLine } from "@/components/admin/TrotroLists";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { Bar, Empty, NeedsMigration, Switch } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { lineCounts } from "@/lib/trotroCounts";
import type { CarRental, TrotroRoute, TrotroStation, VenueAccess } from "@/lib/transit";

export const dynamic = "force-dynamic";

type Db = Awaited<ReturnType<typeof adminDataClient>>;
type Named = { id: string; name: string };
const fare = (x: unknown) => (x == null ? null : Number(x));

/** Each part reads its own rows and nobody else's: the page used to read all five to show one. */
const PARTS: { key: string; label: string; show: (db: Db) => Promise<ReactNode> }[] = [
  {
    key: "map",
    label: "Mapped routes",
    show: async (db) => {
      const [lines, counts] = await Promise.all([
        fetchAllRows<Record<string, unknown>>((a, b) =>
          db.from("trotro_lines").select("id, gtfs_route_id, name, headsign, headway_mins, status, called_as, fare_min_ghs, fare_max_ghs, notes, checked_on").order("name").order("id").range(a, b)
        ).catch(() => null),
        lineCounts().catch(() => ({}) as Awaited<ReturnType<typeof lineCounts>>),
      ]);
      if (!lines) return <NeedsMigration file="0060_trotro_lines.sql" />;
      if (!lines.length)
        return (
          <Empty icon="map">
            The 2019 route map isn&apos;t loaded. Run <b>npm run transit:import</b> in the project folder.
          </Empty>
        );
      return (
        <TrotroMap
          lines={lines.map(
            (l): MapLine => ({
              id: l.id as string,
              route: (l.gtfs_route_id as string | null) ?? (l.id as string),
              name: l.name as string,
              headsign: (l.headsign as string | null) ?? null,
              every: (l.headway_mins as number | null) ?? null,
              status: l.status as MapLine["status"],
              called_as: (l.called_as as string | null) ?? null,
              fare_min_ghs: fare(l.fare_min_ghs),
              fare_max_ghs: fare(l.fare_max_ghs),
              notes: (l.notes as string | null) ?? null,
              checked_on: (l.checked_on as string | null) ?? null,
              stops: counts[l.id as string]?.[0] ?? 0,
              near: counts[l.id as string]?.[1] ?? 0,
            })
          )}
        />
      );
    },
  },
  {
    key: "stations",
    label: "Stations",
    show: async (db) => {
      const [stations, areas] = await Promise.all([db.from("trotro_stations").select("*").order("name"), db.from("areas").select("id, name").order("name")]);
      if (stations.error) return <NeedsMigration file="0059_getting_around.sql" />;
      return <Stations stations={stations.data as TrotroStation[]} areas={(areas.data ?? []) as Named[]} />;
    },
  },
  {
    key: "rides",
    label: "Rides",
    show: async (db) => {
      const [stations, rides] = await Promise.all([db.from("trotro_stations").select("*").order("name"), db.from("trotro_routes").select("*").order("created_at")]);
      if (stations.error || rides.error) return <NeedsMigration file="0059_getting_around.sql" />;
      return <Rides stations={stations.data as TrotroStation[]} rides={rides.data as TrotroRoute[]} />;
    },
  },
  {
    key: "directions",
    label: "To our places",
    show: async (db) => {
      const [access, stations, areas, venues] = await Promise.all([
        db.from("venue_access").select("venue_id, landmark, station_id, drop_point, walk_minutes, walk_directions, checked_on"),
        db.from("trotro_stations").select("id, name").order("name"),
        db.from("areas").select("id, name"),
        fetchAllRows<{ id: string; name: string; area_id: string | null; lat: number | null }>((a, b) => db.from("venues").select("id, name, area_id, lat").eq("is_active", true).order("name").order("id").range(a, b)),
      ]);
      if (access.error) return <NeedsMigration file="0059_getting_around.sql" />;
      const byVenue = new Map((access.data as VenueAccess[]).map((a) => [a.venue_id, a]));
      const area = new Map(((areas.data ?? []) as Named[]).map((a) => [a.id, a.name]));
      return (
        <Directions
          stations={(stations.data ?? []) as Named[]}
          venues={venues.map((v): AccessLine => ({ id: v.id, name: v.name, area: area.get(v.area_id ?? "") ?? "", pin: v.lat != null, access: byVenue.get(v.id) ?? null }))}
        />
      );
    },
  },
  {
    key: "rentals",
    label: "Car rentals",
    show: async (db) => {
      const { data, error } = await db.from("car_rentals").select("*").order("name");
      if (error) return <NeedsMigration file="0059_getting_around.sql" />;
      return <Rentals rentals={data as CarRental[]} />;
    },
  },
];

/** Getting about without a car (0059, 0060), a part at a time. */
export default async function AdminTrotrosPage({ searchParams }: { searchParams: { part?: string } }) {
  const db = await adminDataClient();
  const part = PARTS.find((p) => p.key === searchParams.part) ?? PARTS[0];
  return (
    <>
      <Bar
        end={
          <a href="/getting-there" target="_blank" rel="noreferrer" className="adm-quiet">
            See the page <AdminIcon name="external" size={14} />
          </a>
        }
      >
        <Switch label="Part" current={part.key} options={PARTS.map((p, i) => ({ key: p.key, label: p.label, href: i ? `/admin/getting-around?part=${p.key}` : "/admin/getting-around" }))} />
      </Bar>
      {await part.show(db)}
    </>
  );
}
