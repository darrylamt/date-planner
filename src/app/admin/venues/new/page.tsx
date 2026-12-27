import { adminDataClient } from "@/lib/adminAuth";
import { VenueForm } from "@/components/admin/VenueForm";
import { areaCentroids } from "@/lib/areaCentroids";
import { menuOwners } from "@/lib/menuOwners";
import type { Area } from "@/lib/types";

export const dynamic = "force-dynamic";

/** A new place: found on Google, checked, saved, and on to its menu. `?find=` starts the search with a name somebody asked for. */
export default async function NewVenuePage({ searchParams }: { searchParams: { find?: string } }) {
  const supabase = await adminDataClient();
  const [{ data: areas }, centroids, owners] = await Promise.all([supabase.from("areas").select("*").order("name"), areaCentroids(supabase), menuOwners(supabase)]);
  return (
    <>
      <h1 className="mb-5">Add a venue</h1>
      <VenueForm areas={(areas ?? []) as Area[]} areaCentres={centroids} menuOwners={owners} venue={null} schedules={[]} find={searchParams.find?.slice(0, 100)} />
    </>
  );
}
