"use client";

import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Empty } from "./ui";
import { useCounts } from "./adminLive";
import type { Counts } from "./adminNavModel";

/** One line: how many, of what, and where to go about it. */
type Line = { n: (c: Counts) => number | undefined; one: string; many: string; href: string };

/** Somebody is on the other end of each of these. */
const WAITING: Line[] = [
  { n: (c) => c.groupReports, one: "group message reported", many: "group messages reported", href: "/admin/inbox" },
  { n: (c) => c.openReports, one: "report about a place", many: "reports about places", href: "/admin/inbox" },
  { n: (c) => c.openIssues, one: "problem with the app", many: "problems with the app", href: "/admin/inbox" },
  { n: (c) => c.reviewsWaiting, one: "review to check", many: "reviews to check", href: "/admin/reviews" },
  { n: (c) => c.phonesReported, one: "phone number reported", many: "phone numbers reported", href: "/admin/phones" },
  { n: (c) => c.vendorApplications, one: "shop wants to join", many: "shops want to join", href: "/admin/vendors" },
];

/** Work, with nobody waiting on it: first what no plan can use, then what makes a plan worse. */
const WORK: { title: string; lines: Line[] }[] = [
  {
    title: "Kept out of plans",
    lines: [
      { n: (c) => c.unpriced, one: "place with no price", many: "places with no price", href: "/admin/unpriced" },
      { n: (c) => c.eventsUnplanned, one: "event with no price or venue", many: "events with no price or venue", href: "/admin/events/unplanned" },
      { n: (c) => c.listingsWaiting, one: "event to approve", many: "events to approve", href: "/admin/listings" },
      { n: (c) => c.gaderinWaiting, one: "Gaderin activity with no venue", many: "Gaderin activities with no venue", href: "/admin/gaderin" },
    ],
  },
  {
    title: "Could be better",
    lines: [
      { n: (c) => c.phonesPending, one: "phone number to check", many: "phone numbers to check", href: "/admin/phones" },
      { n: (c) => c.noHours, one: "place with no opening hours", many: "places with no opening hours", href: "/admin/venues?filter=no-hours" },
      { n: (c) => c.thinMenus, one: "menu with few dishes", many: "menus with few dishes", href: "/admin/menu?show=few" },
      { n: (c) => c.staleMenus, one: "menu older than 90 days", many: "menus older than 90 days", href: "/admin/menu?show=old" },
    ],
  },
];

/**
 * Today's lists, drawn from the numbers the menu already has (adminLive.ts):
 * nothing more to read, and the two can never disagree.
 */
export function Waiting() {
  const counts = useCounts();
  if (!counts) return <Rows n={1} />;
  const lines = WAITING.filter((l) => l.n(counts));
  return lines.length ? <Lines lines={lines} counts={counts} urgent /> : <Empty>Nothing is waiting for you.</Empty>;
}

export function Work() {
  const counts = useCounts();
  return (
    <div className="grid items-start gap-x-6 gap-y-8 lg:grid-cols-2">
      {WORK.map((w) => {
        const lines = counts ? w.lines.filter((l) => l.n(counts)) : [];
        return (
          <section key={w.title}>
            <h2 className="adm-section-title mb-3">{w.title}</h2>
            {!counts ? <Rows n={4} /> : lines.length ? <Lines lines={lines} counts={counts} /> : <Empty>All done.</Empty>}
          </section>
        );
      })}
    </div>
  );
}

function Lines({ lines, counts, urgent }: { lines: Line[]; counts: Counts; urgent?: boolean }) {
  return (
    <div className="adm-list">
      {lines.map((l) => {
        const n = l.n(counts) ?? 0;
        return (
          <AdminLink key={l.many} href={l.href} className="adm-row">
            <b className={urgent ? "text-flame" : undefined}>{n.toLocaleString("en-GB")}</b>
            <span className="min-w-0 flex-1">{n === 1 ? l.one : l.many}</span>
            <AdminIcon name="arrow" size={16} />
          </AdminLink>
        );
      })}
    </div>
  );
}

function Rows({ n }: { n: number }) {
  return (
    <div className="adm-list" aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="adm-row">
          <div className="adm-skel h-4 w-8" />
          <div className="adm-skel h-4 w-44" />
        </div>
      ))}
    </div>
  );
}
