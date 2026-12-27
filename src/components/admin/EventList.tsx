"use client";

import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { dayLabel, ticketLabel } from "./eventWords";
import { Bar, Empty, Switch } from "./ui";

/** One event, whatever number of dates it runs on. */
export interface EventLine {
  /** Its next date, which is the one that opens. */
  id: string;
  title: string;
  date: string;
  time: string | null;
  /** Dates after that one. */
  more: number;
  venue: string | null;
  area: string | null;
  cost: number | null;
  activity: boolean;
  audience: string | null;
  missing: string[];
  off: boolean;
}

const FILTERS: { id: string; label: string; test: (e: EventLine) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "events", label: "Events", test: (e) => !e.activity },
  { id: "activities", label: "Activities", test: (e) => e.activity },
  { id: "missing", label: "Missing something", test: (e) => e.missing.length > 0 },
  { id: "off", label: "Switched off", test: (e) => e.off },
];

function Tags({ e }: { e: EventLine }) {
  return (
    <>
      {e.off ? <span className="badge b-off">Off</span> : null}
      {e.audience ? <span className="badge b-off">{e.audience}</span> : null}
      {e.missing.map((m) => (
        <span key={m} className="badge b-stale">
          {m}
        </span>
      ))}
    </>
  );
}

/** What is on, a line for each event: one on every Friday is one line, not a dozen. */
export function EventList({ events, past }: { events: EventLine[]; past: boolean }) {
  const [picked, pick] = useParam("show", "all");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const list = usePagedRows(events.filter(filter.test), (e, needle) => fold(`${e.title} ${e.venue ?? ""} ${e.area ?? ""} ${dayLabel(e.date)}`).includes(needle), undefined, past ? "past" : "");
  const more = (e: EventLine) => (e.more ? (past ? `and ${e.more} before` : `and ${e.more} more ${e.more === 1 ? "date" : "dates"}`) : null);

  return (
    <>
      <Bar
        end={
          <AdminLink href="/admin/events/new" className="btn btnsm">
            <AdminIcon name="plus" size={15} /> Add an event
          </AdminLink>
        }
      >
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Event, venue or area" />
        <Switch
          label="When"
          current={past ? "past" : "next"}
          options={[
            { key: "next", label: "Coming up", href: "/admin/events" },
            { key: "past", label: "Past", href: "/admin/events?when=past" },
          ]}
        />
      </Bar>
      <div className="mb-4">
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: events.filter(f.test).length }))}
          current={filter.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </div>
      {list.total ? (
        <TableBox>
          <table className="tbl w-full">
            <thead>
              <tr>
                <th className="hidden w-[150px] md:table-cell">When</th>
                <th>Event</th>
                <th className="hidden md:table-cell">Where</th>
                <th className="hidden md:table-cell">Ticket</th>
                <th className="hidden sm:table-cell" />
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((e) => (
                <LinkRow key={e.id} href={`/admin/events/${e.id}`} className={e.off ? "adm-dim" : ""}>
                  <td className="hidden whitespace-nowrap md:table-cell">
                    <div>
                      <span className="font-semibold">{dayLabel(e.date)}</span> {e.time}
                    </div>
                    {more(e) ? <div className="text-[12.5px] text-mutedbrown">{more(e)}</div> : null}
                  </td>
                  <td>
                    <AdminLink href={`/admin/events/${e.id}`} className="font-semibold">
                      {e.title}
                    </AdminLink>
                    {e.activity ? <div className="hidden text-[12.5px] text-mutedbrown md:block">Activity</div> : null}
                    {/* A phone has room for one column: the rest goes under the name. */}
                    <div className="mt-0.5 text-[12.5px] text-mutedbrown md:hidden">
                      {[[dayLabel(e.date), e.time, more(e)].filter(Boolean).join(" "), e.venue ?? e.area, ticketLabel(e.cost)].filter(Boolean).join(" · ")}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden sm:hidden">
                      <Tags e={e} />
                    </div>
                  </td>
                  <td className="hidden md:table-cell">
                    {e.venue ?? <span className="text-mutedbrown">–</span>}
                    {e.area ? <div className="text-[12.5px] text-mutedbrown">{e.area}</div> : null}
                  </td>
                  <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{ticketLabel(e.cost) ?? <span className="text-mutedbrown">–</span>}</td>
                  <td className="hidden sm:table-cell">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Tags e={e} />
                    </div>
                  </td>
                </LinkRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "calendar"}>{list.query ? `No event here matches “${list.query}”.` : "None."}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "event" : "events"} />
    </>
  );
}
