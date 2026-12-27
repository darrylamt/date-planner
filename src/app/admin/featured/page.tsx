import { adminDataClient } from "@/lib/adminAuth";
import { FeaturedShelf, type Featured } from "@/components/admin/FeaturedShelf";
import { todayIso } from "@/components/admin/dates";

export const dynamic = "force-dynamic";

/** The shelf on the app's home screen (0040): what is on it, what is coming, and what has been. */
export default async function AdminFeaturedPage() {
  const db = await adminDataClient();
  const { data } = await db
    .from("featured_venues")
    .select("id, venue_id, starts_on, ends_on, headline, is_paid, sort, venues(name, areas(name)), events(title)")
    .order("starts_on", { ascending: false })
    .limit(400);
  type Row = Omit<Featured, "venue" | "area" | "event"> & { venues: { name: string; areas: { name: string } | null } | null; events: { title: string } | null };
  const today = todayIso();
  const rows = ((data ?? []) as unknown as Row[])
    .map(({ venues, events, ...r }): Featured => ({ ...r, sort: Number(r.sort ?? 0), venue: venues?.name ?? "A venue no longer listed", area: venues?.areas?.name ?? null, event: events?.title ?? null }))
    // What is on, in the order the app shows it; the rest by date.
    .sort((a, b) => Number(b.ends_on >= today) - Number(a.ends_on >= today) || (a.ends_on >= today ? a.sort - b.sort : b.ends_on.localeCompare(a.ends_on)));
  return <FeaturedShelf rows={rows} />;
}
