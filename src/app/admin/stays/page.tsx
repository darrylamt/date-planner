import { StayList, type StayLine } from "@/components/admin/StayList";
import { NeedsMigration } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { STAY_KINDS } from "@/lib/stays";

export const dynamic = "force-dynamic";

interface Row {
  id: string;
  name: string;
  is_active: boolean;
  image_url: string | null;
  stay_details: { kind: string; region: string; town: string | null; rates_checked_on: string | null } | null;
  stay_rooms: { price_per_night_ghs: number | null; is_active: boolean }[] | null;
}

/** Places to stay (0099): where each one is, what a night costs and what is still missing. */
export default async function AdminStaysPage() {
  const db = await adminDataClient(["stays"]);
  const { data, error } = await db
    .from("venues")
    .select("id, name, is_active, image_url, stay_details(kind, region, town, rates_checked_on), stay_rooms(price_per_night_ghs, is_active)")
    .eq("type", "stay")
    .order("name");
  if (error) return <NeedsMigration file="0099_stays.sql" />;

  const lines = ((data ?? []) as unknown as Row[]).map((s): StayLine => {
    const rooms = (s.stay_rooms ?? []).filter((r) => r.is_active);
    const nights = rooms.filter((r) => r.price_per_night_ghs != null).map((r) => Number(r.price_per_night_ghs));
    return {
      id: s.id,
      name: s.name,
      kind: STAY_KINDS.find((k) => k.id === s.stay_details?.kind)?.label ?? "Stay",
      town: s.stay_details?.town ?? null,
      region: s.stay_details?.region ?? null,
      rooms: rooms.length,
      night: nights.length ? [Math.min(...nights), Math.max(...nights)] : null,
      checked: nights.length ? (s.stay_details?.rates_checked_on ?? null) : null,
      picture: Boolean(s.image_url),
      closed: !s.is_active,
    };
  });
  return <StayList stays={lines} />;
}
