import { notFound, redirect } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { VenueForm } from "@/components/admin/VenueForm";
import { VenueHead } from "@/components/admin/VenueHead";
import { areaCentroids } from "@/lib/areaCentroids";
import { menuOwners } from "@/lib/menuOwners";
import type { Area, Venue, VenueSchedule } from "@/lib/types";

export const dynamic = "force-dynamic";

/** One place's details. Its menu and its photos are tabs of their own. */
export default async function EditVenuePage({ params }: { params: { id: string } }) {
  const supabase = await adminDataClient();
  const [{ data: areas }, { data }, { data: fixtures }, centroids, owners] = await Promise.all([
    supabase.from("areas").select("*").order("name"),
    supabase.from("venues").select("*").eq("id", params.id).maybeSingle(),
    supabase.from("venue_schedules").select("*").eq("venue_id", params.id).order("weekday").order("starts_minute"),
    areaCentroids(supabase),
    menuOwners(supabase, params.id),
  ]);
  if (!data) notFound();
  const venue = data as Venue;
  // A place to stay has its own form (0099), which knows its rooms and region.
  if ((venue as { type?: string }).type === "stay") redirect(`/admin/stays/${params.id}`);
  const area = ((areas ?? []) as Area[]).find((x) => x.id === venue.area_id)?.name ?? null;

  return (
    <>
      <VenueHead at="details" venue={{ id: venue.id, name: venue.name, area, active: venue.is_active }} />
      <VenueForm areas={(areas ?? []) as Area[]} areaCentres={centroids} menuOwners={owners} venue={venue} schedules={(fixtures ?? []) as VenueSchedule[]} />
    </>
  );
}
