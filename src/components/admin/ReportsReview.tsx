"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { fold } from "@/lib/fold";
import { Card, ago } from "./Card";
import { ADMIN_PAGE_SIZE, Pager, SearchBox, usePagedRows } from "./TableControls";

/**
 * What people out in the city say is wrong with a place.
 *
 * Grouped by venue rather than listed by time, because three people saying a
 * place has shut is one fact, not three rows, and the count is the part worth
 * acting on. The most-reported venue sits at the top for the same reason.
 *
 * Every action here is a person's decision. A report never edits the catalog
 * on its own: a price anyone could change from a phone is a price anyone could
 * change to anything.
 */
export interface ReportRow {
  id: string;
  venue_id: string;
  venue_name: string;
  area: string;
  report_type: string;
  note: string | null;
  suggested_price_ghs: number | null;
  rating: number | null;
  current_aesthetics: number | null;
  created_at: string;
  current_price: number | null;
  pricing_mode: string;
  is_active: boolean;
}

const TYPE_LABEL: Record<string, string> = {
  aesthetics: "How it looks",
  price: "The price is different",
  closed: "Closed, or not there",
  phone: "The number is wrong",
  wrong_info: "Something is wrong",
  other: "Something else",
};

const stars = (n: number) => "★".repeat(n);

export function ReportsReview({ rows }: { rows: ReportRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ venue: string; why: string } | null>(null);

  const byVenue = new Map<string, ReportRow[]>();
  for (const r of rows) byVenue.set(r.venue_id, [...(byVenue.get(r.venue_id) ?? []), r]);
  const groups = [...byVenue.values()].sort((a, b) => b.length - a.length);
  const paged = usePagedRows(groups, (g, needle) => fold(g[0].venue_name).includes(needle));

  async function act(venueId: string, action: "dismiss" | "reviewed" | "apply_price" | "apply_rating" | "deactivate", value?: number) {
    setBusy(venueId);
    setFailed(null);
    try {
      const res = await fetch("/api/admin/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, action, value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "That did not work.");
      router.refresh();
    } catch (e) {
      setFailed({ venue: venueId, why: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      {groups.length > ADMIN_PAGE_SIZE ? (
        <div className="mb-3">
          <SearchBox value={paged.query} onChange={paged.setQuery} placeholder="Search places" />
        </div>
      ) : null}

      <div className="grid gap-3">
        {paged.pageRows.map((reports) => {
          const v = reports[0];
          const off = busy === v.venue_id;
          /* The clearest suggested price is the one most people agree on. */
          const prices = reports.flatMap((r) => r.suggested_price_ghs ?? []).sort((a, b) => a - b);
          const price = prices.length ? prices[Math.floor(prices.length / 2)] : null;
          const ratings = reports.flatMap((r) => r.rating ?? []);
          const rating = ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null;
          const closed = reports.some((r) => r.report_type === "closed");
          return (
            <Card
              key={v.venue_id}
              title={
                <>
                  <Link href={`/admin/venues/${v.venue_id}`} prefetch={false} className="hover:underline">
                    {v.venue_name}
                  </Link>
                  <span className="ml-2 font-normal text-mutedbrown">{v.area}</span>
                </>
              }
              when={reports.length === 1 ? v.created_at : undefined}
              tag={v.is_active ? (reports.length > 1 ? `${reports.length} reports` : null) : "Switched off"}
              alert={!v.is_active}
              actions={
                <>
                  {price !== null && v.pricing_mode === "per_person" ? (
                    <button className="btn btnsm" disabled={off} onClick={() => void act(v.venue_id, "apply_price", price)}>
                      Change the price to GHS {price}
                      {v.current_price ? ` (now ${v.current_price})` : ""}
                    </button>
                  ) : null}
                  {price !== null && v.pricing_mode !== "per_person" ? (
                    <Link href={`/admin/venues/${v.venue_id}`} prefetch={false} className="btn btnsm">
                      Change its rate
                    </Link>
                  ) : null}
                  {rating !== null && rating !== v.current_aesthetics ? (
                    <button className="btn btnsm" disabled={off} onClick={() => void act(v.venue_id, "apply_rating", rating)}>
                      Change its looks to {stars(rating)}
                      {v.current_aesthetics !== null ? ` (now ${stars(v.current_aesthetics)})` : ""}
                    </button>
                  ) : null}
                  {closed && v.is_active ? (
                    <button className="btn btnsm" disabled={off} onClick={() => void act(v.venue_id, "deactivate")}>
                      Switch it off
                    </button>
                  ) : null}
                  <button className="btn2 btnsm" disabled={off} onClick={() => void act(v.venue_id, "reviewed")}>
                    Dealt with
                  </button>
                  <button className="btn2 btnsm" disabled={off} onClick={() => void act(v.venue_id, "dismiss")}>
                    Ignore
                  </button>
                  {failed?.venue === v.venue_id ? <span className="text-[13px] text-staletext">{failed.why}</span> : null}
                </>
              }
            >
              <ul className="mt-2 grid gap-2">
                {reports.map((r) => (
                  <li key={r.id} className="text-[14.5px]">
                    {TYPE_LABEL[r.report_type] ?? r.report_type}
                    {r.suggested_price_ghs !== null ? `: GHS ${r.suggested_price_ghs}` : null}
                    {r.rating !== null ? <span className="text-flame"> {stars(r.rating)}</span> : null}
                    {reports.length > 1 ? (
                      <span suppressHydrationWarning className="ml-2 text-[13px] text-mutedbrown">
                        {ago(r.created_at)}
                      </span>
                    ) : null}
                    {r.note ? <div className="mt-0.5 break-words text-mutedbrown">“{r.note}”</div> : null}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>

      {paged.total === 0 ? <p className="text-[14px] text-mutedbrown">No reported place matches “{paged.query}”.</p> : null}
      {groups.length > ADMIN_PAGE_SIZE ? (
        <Pager page={paged.page} pageCount={paged.pageCount} start={paged.start} count={paged.pageRows.length} total={paged.total} unit="places" onGoTo={paged.goTo} />
      ) : null}
    </div>
  );
}
