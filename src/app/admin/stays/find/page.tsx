import { StayFinder, type FinderDestination } from "@/components/admin/StayFinder";
import { NeedsMigration } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

/** The stay finder, near a destination (?d= opens it on one). */
export default async function AdminFindStaysPage({ searchParams }: { searchParams: { d?: string } }) {
  const db = await adminDataClient(["stays"]);
  const { data, error } = await db.from("destinations").select("slug, name, region").eq("is_active", true).not("lat", "is", null).order("sort").order("name");
  if (error) return <NeedsMigration file="0101_trips.sql" />;
  return <StayFinder destinations={(data ?? []) as FinderDestination[]} initial={searchParams.d ?? ""} />;
}
