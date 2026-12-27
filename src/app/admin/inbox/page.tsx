import { adminDataClient } from "@/lib/adminAuth";
import { groupReports, openIssues, openReports, waitingReviews } from "@/lib/adminInbox";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { AdminLink } from "@/components/admin/AdminLink";
import { GroupReportsQueue } from "@/components/admin/GroupReportsQueue";
import { InboxKinds, type InboxKind } from "@/components/admin/InboxKinds";
import { IssuesReview } from "@/components/admin/IssuesReview";
import { ReportsReview } from "@/components/admin/ReportsReview";
import { ReviewsQueue } from "@/components/admin/ReviewsQueue";
import { Empty } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

/**
 * Everything somebody is waiting on, on one page (27 Dec 2026). It was four
 * pages, two of them called reports, and each one empty most days.
 *
 * Group messages come first: Apple expects those answered within a day.
 */
export default async function AdminInboxPage() {
  const db = await adminDataClient();
  const only = { count: "exact", head: true } as const;
  const [groups, reviews, places, app, phones, shops] = await Promise.all([
    groupReports(db),
    waitingReviews(db),
    openReports(db),
    openIssues(db),
    db.from("venues").select("id", only).gt("phone_report_count", 0),
    db.from("vendor_applications").select("id", only).eq("status", "new"),
  ]);

  const kinds = [
    { id: "groups", label: "Group messages", n: groups.length, body: <GroupReportsQueue items={groups} /> },
    { id: "reviews", label: "Reviews", n: reviews?.length ?? 0, body: <ReviewsQueue items={reviews ?? []} /> },
    { id: "places", label: "Places", n: places.length, body: <ReportsReview rows={places} /> },
    { id: "app", label: "The app", n: app.length, body: <IssuesReview rows={app} /> },
    { id: "phones", label: "Phone numbers", n: phones.count ?? 0, body: <GoTo href="/admin/phones">Check the numbers people reported</GoTo> },
    { id: "shops", label: "Shops", n: shops.count ?? 0, body: <GoTo href="/admin/vendors">Answer the shops that want to join</GoTo> },
  ].filter((k: InboxKind) => k.n > 0);

  return kinds.length ? <InboxKinds kinds={kinds} /> : <Empty>Nothing is waiting for you.</Empty>;
}

/** Answered on a page of its own. */
function GoTo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <div className="adm-list">
      <AdminLink href={href} className="adm-row">
        <span className="flex-1">{children}</span>
        <AdminIcon name="arrow" size={16} />
      </AdminLink>
    </div>
  );
}
