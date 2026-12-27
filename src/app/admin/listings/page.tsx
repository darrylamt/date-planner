import { adminDataClient } from "@/lib/adminAuth";
import { ListingsReview, type Listing } from "@/components/admin/ListingsReview";
import { NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

type Row = Omit<Listing, "suggested"> & { suggested: { id: string; name: string; area_id: string; is_active: boolean; areas: { name: string } | null } | null };

/** Events read from ticketing sites (0118; scripts/scrape-tickets.ts), soonest first, only those still to come. */
export default async function AdminListingsPage() {
  const db = await adminDataClient(["events"]);
  const { data, error } = await db
    .from("ticket_listings")
    .select(
      "id, source, url, title, starts_at, place_name, place_address, organiser, price_ghs, sold_out, image_url, description, suggested:venues!suggested_venue_id(id, name, area_id, is_active, areas(name))"
    )
    .eq("status", "new")
    .gte("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(500);
  if (error) return <NeedsMigration file="0118_ticket_listings.sql" />;

  const listings = ((data ?? []) as unknown as Row[]).map(({ suggested: v, ...l }) => ({
    ...l,
    suggested: v?.is_active ? { id: v.id, name: v.name, area: v.areas?.name ?? null, area_id: v.area_id } : null,
  }));
  return <ListingsReview listings={listings} />;
}
