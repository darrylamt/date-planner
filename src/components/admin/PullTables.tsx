"use client";

import { AdminLink } from "./AdminLink";
import { PagedTable } from "./PagedTable";
import { DID } from "./pullWords";

/*
 * The two long lists of Kept or swapped. They are sent as plain rows and
 * drawn here: 459 of them sent already drawn made a page of 520 KB.
 */

export interface PlaceRow {
  id: string;
  name: string;
  area: string;
  shown: number;
  kept: number;
  swapped: number;
  /** What people's choices do to it in the next plans. */
  by: number;
}

/** Whole numbers as they are, part-keeps to one place: 0.5, not a rounded 0. */
const num = (n: number) => String(Math.round(n * 10) / 10);

export function PullPlaces({ rows }: { rows: PlaceRow[] }) {
  return (
    <PagedTable
      name="places"
      search="Place or area"
      unit="places"
      empty="Nobody has done anything with a place yet."
      head={
        <>
          <th>Place</th>
          <th className="hidden text-right sm:table-cell">In plans</th>
          <th className="hidden text-right sm:table-cell">Kept</th>
          <th className="hidden text-right sm:table-cell">Swapped out</th>
          <th>In future plans</th>
        </>
      }
      rows={rows.map((r) => ({
        id: r.id,
        href: `/admin/venues/${r.id}`,
        find: `${r.name} ${r.area}`,
        cells: (
          <>
            <td>
              <AdminLink href={`/admin/venues/${r.id}`} className="font-semibold">
                {r.name}
              </AdminLink>
              <div className="text-[12.5px] text-mutedbrown">
                {r.area}
                <span className="sm:hidden">
                  {r.area ? " · " : ""}kept {num(r.kept)}, swapped out {num(r.swapped)}
                </span>
              </div>
            </td>
            <td className="hidden text-right tabular-nums sm:table-cell">{Math.round(r.shown)}</td>
            <td className="hidden text-right tabular-nums sm:table-cell">{num(r.kept)}</td>
            <td className="hidden text-right tabular-nums sm:table-cell">{num(r.swapped)}</td>
            <td className="whitespace-nowrap">
              {Math.abs(r.by) < 0.05 ? (
                <span className="text-mutedbrown">No change</span>
              ) : (
                <span className="font-semibold" style={{ color: r.by > 0 ? "var(--a-ok)" : "var(--a-danger)" }}>
                  {r.by > 0 ? "▲ Up" : "▼ Down"} {Math.abs(r.by).toFixed(1)}
                </span>
              )}
            </td>
          </>
        ),
      }))}
    />
  );
}

export interface TapRow {
  id: string;
  venueId: string;
  name: string;
  kind: string;
  item: string | null;
  /** Tells phones apart, without saying whose. */
  phone: string;
  /** Already in words: a browser and the server can write a time differently. */
  at: string;
}

export function PullLatest({ rows }: { rows: TapRow[] }) {
  return (
    <PagedTable
      name="latest"
      empty="Nothing yet."
      head={
        <>
          <th>Place</th>
          <th className="hidden sm:table-cell">What</th>
          <th className="hidden md:table-cell">Phone</th>
          <th className="text-right">When</th>
        </>
      }
      rows={rows.map((t) => {
        const colour = t.kind === "swapped_away" ? "var(--a-danger)" : t.kind === "saved" || t.kind === "shared" ? "var(--a-ok)" : undefined;
        const what = (
          <>
            <span className={colour ? "font-semibold" : ""} style={{ color: colour }}>
              {DID[t.kind]?.one ?? t.kind.replace(/_/g, " ")}
            </span>
            {t.item ? <span className="text-mutedbrown">, {t.item}</span> : null}
          </>
        );
        return {
          id: t.id,
          cells: (
            <>
              <td>
                <AdminLink href={`/admin/venues/${t.venueId}`} className="font-semibold hover:underline">
                  {t.name}
                </AdminLink>
                <div className="text-[13px] sm:hidden">{what}</div>
              </td>
              <td className="hidden sm:table-cell">{what}</td>
              <td className="hidden font-mono text-[12px] !text-mutedbrown md:table-cell">{t.phone}</td>
              <td className="whitespace-nowrap text-right tabular-nums !text-mutedbrown">{t.at}</td>
            </>
          ),
        };
      })}
    />
  );
}
