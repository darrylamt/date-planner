import { adminDataClient } from "@/lib/adminAuth";
import { latestReviews, waitingReviews } from "@/lib/adminInbox";
import { ReviewsQueue } from "@/components/admin/ReviewsQueue";
import { Empty, NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

/** Reviews (0120): the ones to decide on, then the newest that are showing. */
export default async function AdminReviewsPage() {
  const db = await adminDataClient();
  const [waiting, latest] = await Promise.all([waitingReviews(db), latestReviews(db)]);
  if (!waiting) return <NeedsMigration file="0120_reviews.sql" />;
  // One reported but still showing is already in the first list.
  const showing = latest.filter((r) => !r.reports);
  return (
    <div className="grid max-w-[860px] gap-8">
      <section>
        <h2 className="adm-section-title mb-3">To check</h2>
        {waiting.length ? <ReviewsQueue items={waiting} /> : <Empty>No reviews to check.</Empty>}
      </section>
      {showing.length ? (
        <section>
          <h2 className="adm-section-title mb-3">Showing now</h2>
          <ReviewsQueue items={showing} />
        </section>
      ) : null}
    </div>
  );
}
