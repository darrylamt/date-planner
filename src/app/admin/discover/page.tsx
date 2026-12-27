import { Discover } from "@/components/admin/Discover";
import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { CITY_CENTRES } from "@/lib/neighbourhoods";

export const dynamic = "force-dynamic";

/**
 * Ask Google what is in a town, then choose what belongs in the catalogue.
 * `?area=Aburi&what=bars` arrives from Plans, "What to add next".
 */
export default async function AdminDiscoverPage({ searchParams }: { searchParams: { area?: string; what?: string } }) {
  const db = await adminDataClient();
  const areas = await fetchAllRows<{ id: string; name: string; city: string | null }>((a, b) => db.from("areas").select("id, name, city").order("name").order("id").range(a, b));
  const towns = [...new Set([...Object.keys(CITY_CENTRES), ...areas.map((a) => a.city || "Accra")])];
  return <Discover areas={areas.map((a) => ({ name: a.name, town: a.city || "Accra" }))} towns={towns} start={{ area: searchParams.area, what: searchParams.what }} />;
}
