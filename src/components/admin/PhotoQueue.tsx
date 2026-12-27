"use client";

import { useMemo, useState } from "react";
import { fold } from "@/lib/fold";
import { createClient } from "@/lib/supabase/client";
import { AdminLink } from "./AdminLink";
import { ImageField } from "./ImageField";
import { Pills, Seg, useParam } from "./Pills";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface PhotoRow {
  id: string;
  name: string;
  area: string;
  cover: string | null;
  /** Pictures after the cover. */
  more: number;
  /** Plans it was in over the last 90 days, the team's own left out. */
  plans: number;
  /** One of the fifty without a cover that are planned most. */
  first: boolean;
}

export interface PosterRow {
  id: string;
  title: string;
  date: string;
  venue: string;
  image: string | null;
}

/** A cover and this many more is a finished venue. */
const ENOUGH = 3;

/** The Photos page: the places that need pictures, or the events that need a poster. */
export function PhotoQueue({ venues, events }: { venues: PhotoRow[]; events: PosterRow[] }) {
  const [tab, setTab] = useParam("tab", "venues");
  return (
    <>
      <div className="mb-4">
        <Seg
          label="Pictures of"
          current={tab === "events" ? "events" : "venues"}
          onPick={setTab}
          options={[
            { id: "venues", label: "Venues", n: venues.filter((v) => !v.cover || v.more < ENOUGH).length },
            { id: "events", label: "Events", n: events.filter((e) => !e.image).length },
          ]}
        />
      </div>
      {tab === "events" ? <Posters events={events} /> : <Venues venues={venues} />}
    </>
  );
}

const FILTERS: { id: string; label: string; test: (v: PhotoRow) => boolean }[] = [
  { id: "need", label: "Need pictures", test: (v) => !v.cover || v.more < ENOUGH },
  { id: "first", label: "Do first", test: (v) => v.first },
  { id: "no-cover", label: "No cover", test: (v) => !v.cover },
  { id: "few", label: `Under ${ENOUGH} more`, test: (v) => Boolean(v.cover) && v.more < ENOUGH },
  { id: "all", label: "All", test: () => true },
];

function Venues({ venues }: { venues: PhotoRow[] }) {
  const [picked, pick] = useParam("show", "need");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const sorted = useMemo(
    () => venues.filter(filter.test).sort((a, b) => Number(Boolean(a.cover)) - Number(Boolean(b.cover)) || b.plans - a.plans || a.more - b.more || a.name.localeCompare(b.name)),
    [venues, filter]
  );
  const list = usePagedRows(sorted, (v, needle) => fold(`${v.name} ${v.area}`).includes(needle), undefined, "venues");
  return (
    <>
      <Bar>
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Name or area" />
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: venues.filter(f.test).length }))}
          current={filter.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {list.total ? (
        <TableBox>
          <table className="tbl w-full">
            <thead>
              <tr>
                <th>Venue</th>
                <th className="hidden w-[150px] text-right sm:table-cell">In plans, 90 days</th>
                <th className="hidden w-[140px] text-right sm:table-cell">More pictures</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((v) => (
                <LinkRow key={v.id} href={`/admin/photos/${v.id}`}>
                  <td>
                    <div className="flex items-center gap-3">
                      {v.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.cover} alt="" loading="lazy" className="h-11 w-14 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="grid h-11 w-14 shrink-0 place-items-center rounded-lg border border-dashed border-[#d9d4ce] text-[10.5px] font-semibold text-mutedbrown">No cover</span>
                      )}
                      <div className="min-w-0">
                        <AdminLink href={`/admin/photos/${v.id}`} className="font-semibold">
                          {v.name}
                        </AdminLink>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-mutedbrown">
                          <span>
                            {v.area}
                            {v.plans ? <span className="sm:hidden"> · in {v.plans === 1 ? "1 plan" : `${v.plans} plans`}</span> : null}
                          </span>
                          {v.first ? <span className="badge b-stale">Do first</span> : null}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="hidden text-right tabular-nums sm:table-cell">{v.plans || "–"}</td>
                  <td className="hidden text-right tabular-nums sm:table-cell">{v.more || "–"}</td>
                </LinkRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `No venue here matches “${list.query}”.` : "Every place has its pictures."}</Empty>
      )}
      <Pager {...list.pager} unit="venues" />
    </>
  );
}

function Posters({ events }: { events: PosterRow[] }) {
  const [show, setShow] = useParam("show", "need");
  // What needed a poster when the page opened, so a card does not vanish the moment it is done.
  const [missing] = useState(() => new Set(events.filter((e) => !e.image).map((e) => e.id)));
  const list = usePagedRows(
    events.filter((e) => show === "all" || missing.has(e.id)),
    (e, needle) => fold(`${e.title} ${e.venue}`).includes(needle),
    12,
    "events"
  );
  return (
    <>
      <Bar>
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Event or venue" />
        <Pills
          options={[
            { id: "need", label: "No poster", n: missing.size },
            { id: "all", label: "All", n: events.length },
          ]}
          current={show === "all" ? "all" : "need"}
          onPick={(id) => {
            setShow(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {list.total ? (
        <div className="grid gap-3 md:grid-cols-2">
          {list.pageRows.map((e) => (
            <PosterCard key={e.id} event={e} />
          ))}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `No event here matches “${list.query}”.` : "Every upcoming event has a poster."}</Empty>
      )}
      <Pager {...list.pager} unit="events" />
    </>
  );
}

/** One event's image, saved the moment it is set. */
function PosterCard({ event }: { event: PosterRow }) {
  const [url, setUrl] = useState(event.image ?? "");
  const [failed, setFailed] = useState(false);

  async function save(next: string) {
    setUrl(next);
    setFailed(false);
    const { error } = await createClient().from("events").update({ image_url: next || null }).eq("id", event.id);
    setFailed(Boolean(error));
  }

  return (
    <div className="adm-card">
      <div className="truncate font-semibold">{event.title}</div>
      <div className="mb-3 text-[13px] text-mutedbrown">
        {new Date(`${event.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
        {event.venue ? ` · ${event.venue}` : ""}
      </div>
      <ImageField label="Poster" value={url} onChange={save} folder="events" />
      {failed ? (
        <p className="mt-2 text-[13px] font-semibold text-staletext" role="alert">
          That didn&apos;t save. Try again.
        </p>
      ) : null}
    </div>
  );
}
