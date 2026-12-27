"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EVENT_PLAN_REASONS, type EventPlanReason } from "@/lib/eventPlanStatus";
import { fold } from "@/lib/fold";
import { createClient } from "@/lib/supabase/client";
import { AdminLink } from "./AdminLink";
import { Help } from "./Help";
import { Pills, useParam } from "./Pills";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { VenueBox, type Place } from "./VenueBox";
import { dayLabel, ticketLabel } from "./eventWords";
import { Bar, Empty } from "./ui";

/** One event in the next thirty days, whatever number of dates it runs on. */
export interface UnplannedRow {
  id: string;
  title: string;
  date: string;
  time: string | null;
  /** Dates after that one. */
  more: number;
  venue: Place | null;
  area: string | null;
  cost: number | null;
  reason: EventPlanReason;
  activity: boolean;
  /** Plans made for its days that included it, the team's left out. */
  plans: number;
  /** Its name on Gaderin, when it came from there: the nightly read says where it is, so that is changed there. */
  gaderin: string | null;
}

const FILTERS: { id: string; label: string; empty: string; test: (r: UnplannedRow) => boolean }[] = [
  { id: "fix", label: "Needs a fix", empty: "Nothing to fix. Every event this month can go into plans.", test: (r) => r.reason !== "ok" },
  { id: "unused", label: "In no plan yet", empty: "Every event that can go into plans has been in one.", test: (r) => r.reason === "ok" && !r.plans },
  { id: "used", label: "In plans", empty: "None yet this month.", test: (r) => r.reason === "ok" && r.plans > 0 },
];
/** What keeps an event out of every plan first, then what only costs it a night of events. */
const REASONS = (Object.keys(EVENT_PLAN_REASONS) as EventPlanReason[]).filter((k) => k !== "ok");

/** The month's events that plans can't use, what each one needs, and the ones no plan has used. */
export function EventsWithoutPlans({ rows }: { rows: UnplannedRow[] }) {
  const [picked, pick] = useParam("show", rows.some(FILTERS[0].test) ? "fix" : "unused");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const shown = rows.filter(filter.test);
  if (filter.id === "used") shown.sort((a, b) => b.plans - a.plans || a.date.localeCompare(b.date));
  const list = usePagedRows(shown, (r, n) => fold(`${r.title} ${r.venue?.name ?? ""} ${r.area ?? ""}`).includes(n), undefined, filter.id);

  return (
    <>
      <Bar>
        {shown.length > 10 || list.query ? <SearchBox value={list.query} onChange={list.setQuery} placeholder="Event, venue or area" /> : null}
        <Pills options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: rows.filter(f.test).length }))} current={filter.id} onPick={pick} />
      </Bar>
      {!list.total ? (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `Nothing here matches “${list.query}”.` : filter.empty}</Empty>
      ) : filter.id === "fix" ? (
        <div className="grid gap-6">
          {REASONS.map((reason) => {
            const these = list.pageRows.filter((r) => r.reason === reason);
            if (!these.length) return null;
            return (
              <section key={reason}>
                <div className="mb-2.5 flex items-center gap-1.5">
                  <h2 className="adm-section-title">{EVENT_PLAN_REASONS[reason].label}</h2>
                  <Help about={EVENT_PLAN_REASONS[reason].label} small>
                    {EVENT_PLAN_REASONS[reason].detail}
                  </Help>
                </div>
                <div className="adm-list !overflow-visible">
                  {these.map((r) => (
                    <Line key={`${r.id} ${r.venue?.id ?? ""}`} row={r}>
                      {reason === "no_price" || reason === "no_ticket" ? <Price row={r} /> : <Where row={r} />}
                    </Line>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="adm-list">
          {list.pageRows.map((r) => (
            <Line key={r.id} row={r}>
              {r.plans ? <span className="badge b-ok">In {r.plans === 1 ? "1 plan" : `${r.plans} plans`}</span> : null}
            </Line>
          ))}
        </div>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "event" : "events"} />
    </>
  );
}

function Line({ row: r, children }: { row: UnplannedRow; children?: React.ReactNode }) {
  return (
    <div className="adm-line flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-3">
      <div className="min-w-[240px] flex-1">
        <AdminLink href={`/admin/events/${r.id}`} className="font-semibold hover:underline">
          {r.title}
        </AdminLink>
        <div className="mt-0.5 text-[13px] text-mutedbrown">
          {[
            [dayLabel(r.date), r.time].filter(Boolean).join(", ") + (r.more ? ` and ${r.more} more ${r.more === 1 ? "date" : "dates"}` : ""),
            [r.venue?.name, r.area].filter(Boolean).join(", "),
            ticketLabel(r.cost),
            r.activity ? "Activity" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * Saved to every date of the event still to come, the ones past this month
 * as well: a weekly night is a row a week, and the later ones used to come
 * back to this list a month on.
 */
function useFix(r: UnplannedRow) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(change: { cost_ghs: number } | { venue_id: string; area_id: string }) {
    setBusy(true);
    setError(null);
    const all = createClient().from("events").update(change).eq("title", r.title).gte("event_date", new Date().toISOString().slice(0, 10));
    const its = r.venue ? all.eq("venue_id", r.venue.id) : all.is("venue_id", null);
    const { error } = await ("cost_ghs" in change ? its.is("cost_ghs", null) : its);
    setBusy(false);
    if (error) setError(error.message);
    else router.refresh();
  }
  const said = error ? (
    <p className="basis-full text-[13.5px] font-semibold text-staletext" role="alert">
      {error}
    </p>
  ) : null;
  return { busy, save, said };
}

function Price({ row }: { row: UnplannedRow }) {
  const { busy, save, said } = useFix(row);
  const [price, setPrice] = useState("");
  return (
    <>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (Number(price) > 0) void save({ cost_ghs: Number(price) });
        }}
      >
        <label className="adm-price">
          <span>GHS</span>
          <input inputMode="decimal" aria-label={`Ticket for ${row.title}, GHS a person`} value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
        </label>
        <button className="btn btnsm" disabled={busy || !(Number(price) > 0)}>
          Save
        </button>
        <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void save({ cost_ghs: 0 })}>
          Free entry
        </button>
      </form>
      {said}
    </>
  );
}

function Where({ row }: { row: UnplannedRow }) {
  const { busy, save, said } = useFix(row);
  const [venue, setVenue] = useState(row.venue);
  if (row.gaderin)
    return (
      <AdminLink href={`/admin/gaderin?show=linked&one=${encodeURIComponent(row.gaderin)}`} className="btn2 btnsm">
        Change its venue
      </AdminLink>
    );
  return (
    <>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <div className="min-w-0 flex-1 sm:w-[270px] sm:flex-none">
          <VenueBox value={venue} onChange={setVenue} label={`Venue for ${row.title}`} />
        </div>
        <button type="button" className="btn btnsm" disabled={busy || !venue || venue.id === row.venue?.id} onClick={() => venue && void save({ venue_id: venue.id, area_id: venue.area_id })}>
          Save
        </button>
      </div>
      {said}
    </>
  );
}
