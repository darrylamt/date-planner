"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fold } from "@/lib/fold";
import { safeHref } from "@/lib/safeHref";
import { AdminIcon } from "./AdminIcon";
import { ago } from "./Card";
import { Pills, useParam } from "./Pills";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { VenueBox, type Place } from "./VenueBox";
import { ticketLabel } from "./eventWords";
import { Bar, Empty } from "./ui";

export interface GaderinRow {
  slug: string;
  url: string;
  title: string;
  host: string | null;
  location: string | null;
  price: number | null;
  when: string;
  image: string | null;
  venue: Place | null;
  dismissed: boolean;
}

const FILTERS: { id: string; label: string; empty: string; test: (r: GaderinRow) => boolean }[] = [
  { id: "waiting", label: "Needs a venue", empty: "Every one has its venue.", test: (r) => !r.dismissed && !r.venue },
  { id: "linked", label: "Linked", empty: "None yet.", test: (r) => !r.dismissed && Boolean(r.venue) },
  { id: "dismissed", label: "Not for Duro!", empty: "None.", test: (r) => r.dismissed },
];

/** Gaderin's activities, each put at its venue by hand where the nightly read could not tell. */
export function GaderinActivities({ rows, lastRead }: { rows: GaderinRow[]; lastRead: string | null }) {
  const [picked, pick] = useParam("show", "waiting");
  /** Opened from one event's page: only that one. */
  const [one, setOne] = useParam("one", "");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const single = one ? rows.find((r) => r.slug === one) : undefined;
  const list = usePagedRows(single ? [single] : rows.filter(filter.test), (r, n) => [r.title, r.host, r.location, r.venue?.name].some((s) => fold(s ?? "").includes(n)), undefined, filter.id);

  return (
    <>
      <Bar
        end={
          lastRead ? (
            <span className="text-[13px] text-mutedbrown" suppressHydrationWarning>
              Last read {ago(lastRead)}
            </span>
          ) : null
        }
      >
        {single ? (
          <button type="button" className="adm-pill" aria-pressed="true" aria-label={`Only ${single.title}. Show the rest`} onClick={() => setOne("")}>
            {single.title} <AdminIcon name="x" size={14} />
          </button>
        ) : (
          <>
            <SearchBox value={list.query} onChange={list.setQuery} placeholder="Activity, host or place" />
            <Pills
              options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: rows.filter(f.test).length }))}
              current={filter.id}
              onPick={(id) => {
                pick(id);
                list.goTo(0);
              }}
            />
          </>
        )}
      </Bar>
      {list.total ? (
        <div className="adm-list !overflow-visible">
          {list.pageRows.map((r) => (
            <Activity key={`${r.slug} ${r.venue?.id ?? ""} ${r.dismissed}`} row={r} />
          ))}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `Nothing here matches “${list.query}”.` : filter.empty}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "activity" : "activities"} />
    </>
  );
}

function Activity({ row: r }: { row: GaderinRow }) {
  const router = useRouter();
  const [venue, setVenue] = useState(r.venue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/gaderin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, slug: r.slug }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
    else setError(((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That didn't save.");
  }

  return (
    <div className="adm-line flex flex-wrap items-center gap-x-4 gap-y-3 px-3.5 py-3">
      <div className="flex min-w-[240px] flex-1 items-center gap-3">
        {r.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
        ) : null}
        <div className="min-w-0">
          <a href={safeHref(r.url)} target="_blank" rel="noreferrer" className="font-semibold leading-snug hover:underline">
            {r.title}
          </a>
          <div className="mt-0.5 text-[13px] text-mutedbrown">{[r.when, ticketLabel(r.price), r.host ? `By ${r.host}` : null].filter(Boolean).join(" · ")}</div>
          {r.location ? <div className="text-[13px] text-mutedbrown">At {r.location}</div> : null}
        </div>
      </div>
      {r.dismissed ? (
        <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act({ action: "dismiss", dismissed: false })}>
          Bring it back
        </button>
      ) : (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="w-full sm:w-[270px]">
            <VenueBox value={venue} onChange={setVenue} start={r.location ?? r.host ?? ""} near="Ghana" label={`Venue for ${r.title}`} keep={Boolean(r.venue)} />
          </div>
          {!r.venue || (venue && venue.id !== r.venue.id) ? (
            <button type="button" className="btn btnsm" disabled={busy || !venue} onClick={() => venue && void act({ action: "link", venueId: venue.id })}>
              {r.venue ? "Move it" : "Link"}
            </button>
          ) : (
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act({ action: "unlink" })}>
              Unlink
            </button>
          )}
          <button type="button" className="adm-quiet" disabled={busy} onClick={() => void act({ action: "dismiss", dismissed: true })}>
            Not for Duro!
          </button>
        </div>
      )}
      {error ? (
        <p className="basis-full text-[13.5px] font-semibold text-staletext" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
