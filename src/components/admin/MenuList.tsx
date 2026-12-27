"use client";

import { useMemo } from "react";
import { fold } from "@/lib/fold";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface MenuListRow {
  id: string;
  name: string;
  area: string;
  type: string;
  dishes: number;
  updated: string | null;
  /** Another branch holds its menu. */
  shared: boolean;
  none: boolean;
  few: boolean;
  noDrinks: boolean;
  noFood: boolean;
  old: boolean;
}

const FILTERS: { id: string; label: string; test: (r: MenuListRow) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "none", label: "No menu", test: (r) => r.none },
  { id: "few", label: "Few dishes", test: (r) => r.few },
  { id: "no-drinks", label: "No drinks", test: (r) => r.noDrinks },
  { id: "no-food", label: "No food", test: (r) => r.noFood },
  { id: "old", label: "Old prices", test: (r) => r.old },
];

const missing = (r: MenuListRow) => r.none || r.few || r.noDrinks || r.noFood || r.old;

function when(iso: string | null): string {
  if (!iso) return "–";
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

function Missing({ r }: { r: MenuListRow }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {r.none ? <span className="badge b-stale">No menu</span> : r.few ? <span className="badge b-stale">Few dishes</span> : null}
      {r.noDrinks ? <span className="badge b-stale">No drinks</span> : null}
      {r.noFood ? <span className="badge b-stale">No food</span> : null}
      {r.old ? <span className="badge b-stale">Old prices</span> : null}
    </div>
  );
}

/** Every menu, the shortest first, each opening its own editor. */
export function MenuList({ rows }: { rows: MenuListRow[] }) {
  const [picked, pick] = useParam("show", "all");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const sorted = useMemo(
    () =>
      rows
        .filter(filter.test)
        // Work first: what is missing something, then the shortest. A bridge with no menu is nobody's job.
        .sort(
          (a, b) =>
            (filter.id === "old" ? (a.updated ?? "").localeCompare(b.updated ?? "") : Number(missing(b)) - Number(missing(a)) || (a.dishes || 1e9) - (b.dishes || 1e9)) ||
            a.name.localeCompare(b.name)
        ),
    [rows, filter]
  );
  const list = usePagedRows(sorted, (r, needle) => fold(`${r.name} ${r.area} ${r.type}`).includes(needle));

  return (
    <>
      <Bar>
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Name, area or type" />
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: rows.filter(f.test).length }))}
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
                <th className="hidden sm:table-cell">Missing</th>
                <th className="w-[110px] text-right">Dishes</th>
                <th className="hidden w-[150px] text-right md:table-cell">Last changed</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((r) => (
                <LinkRow key={r.id} href={`/admin/menu/${r.id}`}>
                  <td>
                    <AdminLink href={`/admin/menu/${r.id}`} className="font-semibold">
                      {r.name}
                    </AdminLink>
                    <div className="mt-0.5 text-[12.5px] text-mutedbrown">
                      {[r.area, r.type[0].toUpperCase() + r.type.slice(1), r.shared ? "shares a menu" : ""].filter(Boolean).join(" · ")}
                    </div>
                    <div className="mt-1.5 empty:hidden sm:hidden">
                      <Missing r={r} />
                    </div>
                  </td>
                  <td className="hidden sm:table-cell">
                    <Missing r={r} />
                  </td>
                  <td className="text-right tabular-nums">{r.dishes || "–"}</td>
                  <td className="hidden whitespace-nowrap text-right text-mutedbrown md:table-cell">{when(r.updated)}</td>
                </LinkRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `No menu here matches “${list.query}”.` : "None."}</Empty>
      )}
      <Pager {...list.pager} unit="menus" />
    </>
  );
}
