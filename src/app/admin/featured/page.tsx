import { adminDataClient } from "@/lib/adminAuth";
import { FeaturedManager, type FeaturedRow } from "@/components/admin/FeaturedManager";

export const dynamic = "force-dynamic";

export default async function AdminFeaturedPage() {
  const supabase = await adminDataClient();

  const today = new Date().toISOString().slice(0, 10);
  const [{ data: runs }, { data: venues }, { data: events }] = await Promise.all([
    supabase
      .from("featured_venues")
      .select("id, venue_id, event_id, starts_on, ends_on, headline, is_paid, sort, venues(name, areas(name)), events(title, event_date)")
      .order("starts_on", { ascending: false }),
    supabase.from("venues").select("id, name, areas(name)").eq("is_active", true).order("name").range(0, 4999),
    // Events that can be featured (0104): upcoming, at a venue in the catalogue.
    supabase
      .from("events")
      .select("id, title, event_date, start_time, venue_id, venues(name, areas(name))")
      .eq("is_active", true)
      .gte("event_date", today)
      .not("venue_id", "is", null)
      .order("event_date")
      .range(0, 1999),
  ]);

  const rows: FeaturedRow[] = (runs ?? []).map((r: Record<string, unknown>) => {
    const venue = r.venues as { name?: string; areas?: { name?: string } | null } | null;
    return {
      id: r.id as string,
      venue_id: r.venue_id as string,
      venue_name: venue?.name ?? "Unknown venue",
      area: venue?.areas?.name ?? "",
      event_id: (r.event_id as string | null) ?? null,
      event_title: (r.events as { title?: string } | null)?.title ?? null,
      starts_on: r.starts_on as string,
      ends_on: r.ends_on as string,
      headline: (r.headline as string | null) ?? null,
      is_paid: Boolean(r.is_paid),
      sort: Number(r.sort ?? 0),
    };
  });

  return (
    <FeaturedManager
      rows={rows}
      events={(events ?? []).map((e: Record<string, unknown>) => {
        const v = e.venues as { name?: string; areas?: { name?: string } | null } | null;
        return {
          id: e.id as string,
          title: e.title as string,
          date: e.event_date as string,
          time: ((e.start_time as string | null) ?? "").slice(0, 5),
          venue_id: e.venue_id as string,
          venue: [v?.name, v?.areas?.name].filter(Boolean).join(", "),
        };
      })}
      venues={(venues ?? []).map((v: Record<string, unknown>) => ({
        id: v.id as string,
        name: v.name as string,
        area: ((v.areas as { name?: string } | null)?.name ?? "") as string,
      }))}
    />
  );
}
