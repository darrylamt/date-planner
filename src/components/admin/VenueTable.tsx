"use client";

import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface VenueRow {
  id: string;
  name: string;
  area: string;
  type: string;
  active: boolean;
  /** What plans price it by: its menu, a figure for one person, the door. Null when there is nothing. */
  price: string | null;
  noPrice: boolean;
  noHours: boolean;
  notOnGoogle: boolean;
  oldMenu: boolean;
  byHand: boolean;
}

/**
 * The same rules and the same numbers as the tabs and Today, so a count
 * that is pressed opens exactly the places it counted. `was` is what the
 * filter used to be called in a link somebody kept.
 */
const FILTERS: { id: string; label: string; was?: string; test: (r: VenueRow) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "no-price", label: "No price", was: "unpriced", test: (r) => r.noPrice },
  { id: "no-hours", label: "No hours", test: (r) => r.noHours },
  { id: "not-on-google", label: "Not on Google", was: "unlinked", test: (r) => r.notOnGoogle },
  { id: "old-menu", label: "Old menu", was: "stale", test: (r) => r.oldMenu },
  { id: "price-by-hand", label: "Price by hand", was: "typical-spend", test: (r) => r.byHand },
  { id: "off", label: "Switched off", was: "inactive", test: (r) => !r.active },
];

/** What is missing, in the words of the filter that finds it. */
function Missing({ r }: { r: VenueRow }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {!r.active ? <span className="badge b-off">Off</span> : null}
      {r.noPrice ? <span className="badge b-stale">No price</span> : null}
      {r.noHours ? <span className="badge b-stale">No hours</span> : null}
      {r.oldMenu ? <span className="badge b-stale">Old menu</span> : null}
      {r.notOnGoogle ? <span className="badge b-stale">Not on Google</span> : null}
    </div>
  );
}

/** Every place Duro knows: found by name, or by what it is missing. */
export function VenueTable({ rows }: { rows: VenueRow[] }) {
  const [picked, pick] = useParam("filter", "all");
  const filter = FILTERS.find((f) => f.id === picked || f.was === picked) ?? FILTERS[0];
  const list = usePagedRows(rows.filter(filter.test), (r, needle) => fold(`${r.name} ${r.area} ${r.type}`).includes(needle));

  return (
    <>
      <Bar
        end={
          <AdminLink href="/admin/venues/new" className="btn btnsm">
            <AdminIcon name="plus" size={15} /> Add a venue
          </AdminLink>
        }
      >
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Name, area or type" />
      </Bar>
      <div className="mb-4">
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: rows.filter(f.test).length }))}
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
                <th>Venue</th>
                <th className="hidden md:table-cell">Area</th>
                <th className="hidden lg:table-cell">Type</th>
                <th className="hidden md:table-cell">Priced by</th>
                <th className="hidden sm:table-cell">Missing</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((r) => (
                <LinkRow key={r.id} href={`/admin/venues/${r.id}`} className={r.active ? "" : "adm-dim"}>
                  <td>
                    <AdminLink href={`/admin/venues/${r.id}`} className="font-semibold">
                      {r.name}
                    </AdminLink>
                    {/* A phone has room for one column: the rest goes under the name. */}
                    <div className="mt-0.5 text-[12.5px] text-mutedbrown md:hidden">
                      {[r.area, r.price].filter(Boolean).join(" · ")}
                    </div>
                    <div className="mt-1.5 empty:hidden sm:hidden">
                      <Missing r={r} />
                    </div>
                  </td>
                  <td className="hidden md:table-cell">{r.area}</td>
                  <td className="hidden capitalize lg:table-cell">{r.type}</td>
                  <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{r.price ?? <span className="text-mutedbrown">–</span>}</td>
                  <td className="hidden sm:table-cell">
                    <Missing r={r} />
                  </td>
                </LinkRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `No venue here matches “${list.query}”.` : "None."}</Empty>
      )}
      <Pager {...list.pager} unit="venues" />
    </>
  );
}
