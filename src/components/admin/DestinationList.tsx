"use client";

import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface DestinationLine {
  slug: string;
  name: string;
  region: string;
  photo: string | null;
  off: boolean;
  /** What a trip there still needs. Empty when it is ready. */
  missing: string[];
  /** Where it is a day trip from, when it isn't ready on its own. */
  dayTrip: { from: string; km: number } | null;
  stays: number;
  priced: number;
  ways: number;
  fares: number;
  places: number;
  /** Times people asked for it in 30 days. */
  asked: number;
}

const FILTERS: { id: string; label: string; test: (d: DestinationLine) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "ready", label: "Ready", test: (d) => !d.off && !d.missing.length },
  { id: "day", label: "Day trips", test: (d) => !d.off && d.missing.length > 0 && Boolean(d.dayTrip) },
  { id: "needs", label: "Not ready", test: (d) => !d.off && d.missing.length > 0 && !d.dayTrip },
  { id: "hidden", label: "Hidden", test: (d) => d.off },
];

const first = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

function State({ d }: { d: DestinationLine }) {
  if (d.off) return <span className="badge b-off">Hidden</span>;
  if (!d.missing.length) return <span className="badge b-ok">Ready</span>;
  return (
    <>
      <span className={`badge ${d.dayTrip ? "b-off" : "b-stale"}`}>{d.dayTrip ? `Day trip from ${d.dayTrip.from}` : "Not ready"}</span>
      <div className="mt-1 text-[12.5px] text-mutedbrown">
        {d.dayTrip ? "To stay there: " : ""}
        {d.dayTrip ? d.missing.join(", ") : first(`needs ${d.missing.join(", ")}`)}
      </div>
    </>
  );
}

/** Everywhere a trip can go, and what each place still needs before one can. */
export function DestinationList({ lines }: { lines: DestinationLine[] }) {
  const [picked, pick] = useParam("show", "all");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const list = usePagedRows(lines.filter(filter.test), (d, needle) => fold(`${d.name} ${d.region}`).includes(needle), 40);
  return (
    <>
      <Bar
        end={
          <AdminLink href="/admin/trips/new" className="btn btnsm">
            <AdminIcon name="plus" size={15} /> Add a destination
          </AdminLink>
        }
      >
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Place or region" />
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: lines.filter(f.test).length }))}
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
                <th>Destination</th>
                <th className="hidden md:table-cell">For a trip</th>
                <th className="hidden md:table-cell">Stays with a price</th>
                <th className="hidden md:table-cell">Ways there</th>
                <th className="hidden md:table-cell">Places to go</th>
                <th className="hidden md:table-cell">Asked for, 30 days</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((d) => (
                <LinkRow key={d.slug} href={`/admin/trips/${d.slug}`} className={d.off ? "adm-dim" : ""}>
                  <td>
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {d.photo ? <img src={d.photo} alt="" loading="lazy" className="h-10 w-14 shrink-0 rounded-md object-cover" /> : <span className="h-10 w-14 shrink-0 rounded-md bg-[var(--a-sunken)]" />}
                      <div className="min-w-0">
                        <AdminLink href={`/admin/trips/${d.slug}`} className="font-semibold">
                          {d.name}
                        </AdminLink>
                        <div className="text-[12.5px] text-mutedbrown">{d.region}</div>
                      </div>
                    </div>
                    <div className="mt-2 md:hidden">
                      <State d={d} />
                    </div>
                  </td>
                  <td className="hidden md:table-cell">
                    <State d={d} />
                  </td>
                  <td className="hidden tabular-nums md:table-cell">
                    {d.priced} <span className="text-mutedbrown">of {d.stays}</span>
                  </td>
                  <td className="hidden tabular-nums md:table-cell">{d.ways}</td>
                  <td className="hidden tabular-nums md:table-cell">{d.places}</td>
                  <td className="hidden tabular-nums md:table-cell">{d.asked || <span className="text-mutedbrown">–</span>}</td>
                </LinkRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "compass"}>{list.query ? `No destination here matches “${list.query}”.` : "None."}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "destination" : "destinations"} />
    </>
  );
}
