"use client";

import { useState } from "react";
import { fold } from "@/lib/fold";
import { createClient } from "@/lib/supabase/client";
import type { ReservationStatus } from "@/lib/types";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { useSettled } from "./settled";
import { ADMIN_PAGE_SIZE, Pager, SearchBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface TableAsked {
  id: string;
  venueId: string | null;
  venue: string;
  /** The day and time it is for, in words. */
  when: string;
  over: boolean;
  people: number;
  guest: string | null;
  /** The day it was asked for, and where. */
  asked: string;
  status: ReservationStatus;
}

/** "sent" is what a plan used to call one that had gone to the venue. */
const ANSWERS: [ReservationStatus, string][] = [
  ["requested", "No answer yet"],
  ["confirmed", "Confirmed"],
  ["declined", "Declined"],
  ["cancelled", "Cancelled"],
];

export function ReservationsManager({ rows }: { rows: TableAsked[] }) {
  const [picked, pick] = useParam("show", "next");
  const now = useSettled<ReservationStatus>(rows);
  const views = [
    { id: "next", label: "Coming up", on: (r: TableAsked) => !r.over },
    { id: "over", label: "Past", on: (r: TableAsked) => r.over },
  ];
  // Whichever has something in it, unless one was chosen.
  const view = views.find((v) => v.id === picked && rows.some(v.on)) ?? views.find((v) => rows.some(v.on)) ?? views[0];
  const list = usePagedRows(rows.filter(view.on), (r, needle) => fold(`${r.venue} ${r.guest ?? ""}`).includes(needle));

  return (
    <>
      <Bar>
        {rows.length > ADMIN_PAGE_SIZE ? <SearchBox value={list.query} onChange={list.setQuery} placeholder="Venue or guest" /> : null}
        <Pills
          options={views.map((v) => ({ id: v.id, label: v.label, n: rows.filter(v.on).length }))}
          current={view.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {list.total ? (
        <div className="adm-list">
          {list.pageRows.map((r) => (
            <TableLine key={r.id} row={r} status={now.of(r.id) ?? r.status} onStatus={(s) => now.settle(r.id, s)} />
          ))}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "bookmark"}>{list.query ? `Nothing here matches “${list.query}”.` : "Nobody has asked for a table yet."}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "table" : "tables"} />
    </>
  );
}

function TableLine({ row: r, status, onStatus }: { row: TableAsked; status: ReservationStatus; onStatus: (s: ReservationStatus) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(next: ReservationStatus) {
    setBusy(true);
    setError(null);
    const { data, error: failed } = await createClient().from("reservation_requests").update({ status: next }).eq("id", r.id).select("id");
    setBusy(false);
    if (failed || !data?.length) return setError("That didn't save. Try again.");
    onStatus(next);
  }

  return (
    <div className="adm-line flex flex-wrap items-center gap-x-5 gap-y-2.5 px-3.5 py-3">
      <div className="min-w-[210px] flex-1 max-sm:min-w-full">
        {r.venueId ? (
          <AdminLink href={`/admin/venues/${r.venueId}`} className="font-semibold hover:underline">
            {r.venue}
          </AdminLink>
        ) : (
          <b className="font-semibold">{r.venue}</b>
        )}
        <div className="mt-0.5 text-[13px] text-mutedbrown">
          {r.people === 1 ? "1 person" : `${r.people} people`}
          {r.guest ? ` · ${r.guest}` : ""} · asked {r.asked}
        </div>
      </div>
      <div className="font-semibold tabular-nums max-sm:flex-1 sm:min-w-[150px]">{r.when}</div>
      <div>
        <select className="inp !h-9 !w-[150px]" aria-label={`${r.venue}, what they said`} value={status === "sent" ? "requested" : status} disabled={busy} onChange={(e) => void answer(e.target.value as ReservationStatus)}>
          {ANSWERS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {error ? (
          <p role="alert" className="mt-1 text-[13px] font-semibold text-staletext">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
