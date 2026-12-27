"use client";

import { useEffect, useState } from "react";
import type { Miss } from "@/lib/durobotStats";
import { fold } from "@/lib/fold";
import { AdminLink } from "./AdminLink";
import type { PaletteVenue } from "./CommandPalette";
import { PagedTable } from "./PagedTable";
import { venueNames } from "./adminLive";
import { dateLabel } from "./dates";

const KIND: Record<Miss["kind"], string> = { place: "Place", area: "Area", dish: "Dish", event: "Event" };

const wordsOf = (s: string) =>
  fold(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && w !== "the");

/** A place on file now whose name has every word they used. Whole words: "Pera" is not in "Opera". */
function heldNow(query: string, names: PaletteVenue[]): PaletteVenue | null {
  const asked = wordsOf(query);
  if (!asked.length) return null;
  const has = names.filter((v) => {
    const own = new Set(wordsOf(v.name));
    return asked.every((w) => own.has(w));
  });
  return has.find((v) => v.active) ?? has[0] ?? null;
}

/**
 * What people asked Durobot for and it couldn't find, most asked first: each
 * is something to add. A place added since says so, with its name to check.
 */
export function Misses({ rows }: { rows: Miss[] }) {
  const [names, setNames] = useState<PaletteVenue[] | null>(null);
  useEffect(() => {
    void venueNames().then(setNames);
  }, []);

  return (
    <PagedTable
      name="misses"
      search="What they asked for"
      unit="things"
      empty="It found everything in this time."
      head={
        <>
          <th>Asked for</th>
          <th className="hidden sm:table-cell">Kind</th>
          <th className="text-right">Times</th>
          <th className="hidden sm:table-cell">Last</th>
          <th />
        </>
      }
      rows={rows.map((m) => {
        const held = m.kind === "place" && names ? heldNow(m.query, names) : null;
        return {
          id: `${m.kind}:${m.query}`,
          find: `${m.query} ${KIND[m.kind]} ${m.areas.join(" ")}`,
          cells: (
            <>
              <td>
                <b className="font-semibold">{m.query}</b>
                {m.areas.length ? <span className="text-mutedbrown"> in {m.areas.join(", ")}</span> : null}
                <div className="mt-0.5 text-[12.5px] text-mutedbrown sm:hidden">{KIND[m.kind]}</div>
              </td>
              <td className="hidden sm:table-cell">{KIND[m.kind]}</td>
              <td className="text-right tabular-nums">{m.n}</td>
              <td className="hidden whitespace-nowrap sm:table-cell">{dateLabel(m.last)}</td>
              <td className="text-right">
                {held ? (
                  <AdminLink href={`/admin/venues/${held.id}`} className="text-[13.5px] underline underline-offset-2">
                    We have {held.name}
                  </AdminLink>
                ) : m.kind === "place" && names ? (
                  <AdminLink href={`/admin/venues/new?find=${encodeURIComponent(m.query)}`} className="btn2 btnsm">
                    Add it
                  </AdminLink>
                ) : null}
              </td>
            </>
          ),
        };
      })}
    />
  );
}
