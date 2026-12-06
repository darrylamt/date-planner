import { adminDataClient } from "@/lib/adminAuth";
import { ReviewsQueue, type QueueReview } from "@/components/admin/ReviewsQueue";

export const dynamic = "force-dynamic";

/*
 * Reviews (0120): what waits for the team (held by the filter or by three
 * reports, or reported at all), then the latest that are showing. Apple asks
 * that reports on things people post are acted on promptly: this is where.
 */
export default async function AdminReviewsPage() {
  const db = await adminDataClient();
  const [{ data: waiting, error }, { data: latest }] = await Promise.all([
    db
      .from("venue_reviews")
      .select("id, user_id, body, status, held_reason, reports, created_at, venues(name)")
      .or("status.eq.held,reports.gt.0")
      .neq("status", "removed")
      .order("created_at", { ascending: false })
      .limit(100),
    db.from("venue_reviews").select("id, user_id, body, status, held_reason, reports, created_at, venues(name)").eq("status", "visible").order("created_at", { ascending: false }).limit(40),
  ]);
  if (error) {
    return (
      <div>
        <h1 className="font-display text-[24px] font-bold">Reviews</h1>
        <p className="mt-2 text-mutedbrown">This needs migration 0120.</p>
      </div>
    );
  }

  type Row = { id: string; user_id: string; body: string; status: string; held_reason: string | null; reports: number; created_at: string; venues: { name: string } | null };
  const all = [...((waiting ?? []) as unknown as Row[]), ...((latest ?? []) as unknown as Row[])];
  const users = [...new Set(all.map((r) => r.user_id))];
  const { data: people } = users.length ? await db.from("profiles").select("id, email, display_name").in("id", users) : { data: [] };
  const who = new Map(((people ?? []) as { id: string; email: string | null; display_name: string | null }[]).map((p) => [p.id, [p.display_name, p.email].filter(Boolean).join(", ") || "No name"]));
  const ids = ((waiting ?? []) as unknown as Row[]).map((r) => r.id);
  const { data: reports } = ids.length ? await db.from("review_reports").select("review_id, reason").in("review_id", ids).eq("resolved", false) : { data: [] };
  const reasons = new Map<string, string[]>();
  for (const r of (reports ?? []) as { review_id: string; reason: string | null }[]) if (r.reason) reasons.set(r.review_id, [...(reasons.get(r.review_id) ?? []), r.reason]);
  const shape = (r: Row): QueueReview => ({
    id: r.id,
    venue: r.venues?.name ?? "A venue",
    author: who.get(r.user_id) ?? "Unknown",
    body: r.body,
    status: r.status,
    held_reason: r.held_reason,
    reports: r.reports,
    reasons: reasons.get(r.id) ?? [],
    created_at: r.created_at,
  });

  return (
    <div className="max-w-[860px]">
      <h1 className="font-display text-[24px] font-bold">Reviews</h1>
      <p className="mt-1 text-[14px] text-mutedbrown">
        Reviews the filter held (a phone number, a link, abuse) or that people reported. Show the fair ones, remove the rest.
        Three reports hold a review until you look.
      </p>
      <h2 className="mt-6 text-[17px] font-bold">Waiting for you</h2>
      <ReviewsQueue items={((waiting ?? []) as unknown as Row[]).map(shape)} />
      <h2 className="mt-8 text-[17px] font-bold">Latest showing</h2>
      <ReviewsQueue items={((latest ?? []) as unknown as Row[]).map(shape)} />
    </div>
  );
}
