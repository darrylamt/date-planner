import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { PhotoQueue, type PhotoRow, type PosterRow } from "@/components/admin/PhotoQueue";

export const dynamic = "force-dynamic";

/** The fifty to do first: no cover, in the most plans. */
const FIRST = 50;

/**
 * Photos: the desk for the photos role (0095), and for admins.
 *
 * Venues with no cover first, the ones in the most plans at the top (owner,
 * 9 Nov 2026: "show me which ones need pictures first"): a plan is
 * remembered by its reveal, and a grey box there is seen most where a venue
 * is planned most. Counted from plan_demand over 90 days, the team's own
 * plans left out.
 */
export default async function PhotosPage() {
  const supabase = await adminDataClient(["photos"]);
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();

  const [{ data: venues }, { data: events }, planned] = await Promise.all([
    supabase.from("venues").select("id, name, type, image_url, gallery_urls, areas(name)").eq("is_active", true).order("name"),
    supabase.from("events").select("id, title, event_date, image_url, venues(name)").eq("is_active", true).gte("event_date", today).order("event_date").limit(300),
    fetchAllRows<{ venue_ids: string[] | null }>(
      (a, b) => supabase.from("plan_demand").select("venue_ids").eq("team", false).not("venue_ids", "is", null).gte("created_at", since).order("id").range(a, b),
      1000,
      4
    ),
  ]);

  const inPlans = new Map<string, number>();
  for (const r of planned) for (const id of new Set(r.venue_ids ?? [])) inPlans.set(id, (inPlans.get(id) ?? 0) + 1);

  type V = { id: string; name: string; type: string; image_url: string | null; gallery_urls: string[] | null; areas: { name: string } | null };
  const rows: PhotoRow[] = ((venues ?? []) as unknown as V[]).map((v) => ({
    id: v.id,
    name: v.name,
    area: v.areas?.name ?? "",
    cover: v.image_url || null,
    more: v.gallery_urls?.length ?? 0,
    plans: inPlans.get(v.id) ?? 0,
    first: false,
  }));
  for (const r of rows.filter((r) => !r.cover && r.plans > 0).sort((a, b) => b.plans - a.plans).slice(0, FIRST)) r.first = true;

  type E = { id: string; title: string; event_date: string; image_url: string | null; venues: { name: string } | null };
  const posters: PosterRow[] = ((events ?? []) as unknown as E[]).map((e) => ({ id: e.id, title: e.title, date: e.event_date, venue: e.venues?.name ?? "", image: e.image_url || null }));

  return <PhotoQueue venues={rows} events={posters} />;
}
