"use client";

import type { ReactNode } from "react";
import { fold } from "@/lib/fold";
import { AdminLink } from "./AdminLink";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import type { Change, ChangeLine } from "./changeWords";
import { dayLabel, todayIso } from "./dates";
import { Bar, Empty } from "./ui";

function dayName(iso: string): string {
  const day = iso.slice(0, 10);
  if (day === todayIso()) return "Today";
  if (day === new Date(Date.now() - 864e5).toISOString().slice(0, 10)) return "Yesterday";
  return dayLabel(day);
}

function Line({ l }: { l: ChangeLine }) {
  return (
    <li className="break-words">
      <b className="font-semibold">{l.label}</b>{" "}
      {l.before ? (
        <>
          <s className="text-mutedbrown">{l.before}</s> →{" "}
        </>
      ) : null}
      {l.after ?? "removed"}
    </li>
  );
}

/**
 * Who did what, day by day. The team's changes and the planners' are the same
 * page, and each line is one thing somebody did: a menu of forty dishes typed
 * in one go is one line, not forty.
 */
export function ChangeFeed({ changes, bar, empty }: { changes: Change[]; bar?: ReactNode; empty: string }) {
  const list = usePagedRows(changes, (c, needle) => fold(`${c.who} ${c.what} ${c.about ?? ""} ${c.lines.map((l) => l.label).join(" ")}`).includes(needle), 30);
  return (
    <>
      <Bar>
        {changes.length > 7 ? <SearchBox value={list.query} onChange={list.setQuery} placeholder="Person, place or dish" /> : null}
        {bar}
      </Bar>
      {list.total ? null : <Empty icon={list.query ? "search" : "clock"}>{list.query ? `Nothing here matches “${list.query}”.` : empty}</Empty>}
      <div className="grid gap-5">
        {list.pageRows.map((c, i) => {
          const day = dayName(c.at);
          if (i && dayName(list.pageRows[i - 1].at) === day) return null;
          return (
            <section key={c.id}>
              <h2 className="mb-2 text-[13.5px] font-bold text-mutedbrown" suppressHydrationWarning>
                {day}
              </h2>
              <div className="adm-list">
                {list.pageRows.slice(i, nextDay(list.pageRows, i)).map((x) => (
                  <Row key={x.id} c={x} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <Pager {...list.pager} unit={list.total === 1 ? "change" : "changes"} />
    </>
  );
}

/** Where the day that starts at `from` stops. */
function nextDay(rows: Change[], from: number): number {
  const day = rows[from].at.slice(0, 10);
  const end = rows.findIndex((r, i) => i > from && r.at.slice(0, 10) !== day);
  return end < 0 ? rows.length : end;
}

function Row({ c }: { c: Change }) {
  const short = c.lines.length <= 3;
  return (
    <div className="adm-line grid grid-cols-[46px_minmax(0,1fr)] gap-x-2 px-4 py-2.5 text-[14px] sm:grid-cols-[46px_132px_minmax(0,1fr)]">
      <time className="pt-px text-[13px] tabular-nums text-mutedbrown" dateTime={c.at}>
        {c.at.slice(11, 16)}
      </time>
      <span className="truncate font-semibold">{c.who}</span>
      <div className="col-start-2 flex min-w-0 flex-wrap items-baseline gap-x-2 sm:col-start-3">
        <span className="min-w-0">
          {c.href ? (
            <AdminLink href={c.href} className="hover:underline">
              {c.what}
            </AdminLink>
          ) : (
            c.what
          )}
          {c.about ? <span className="text-mutedbrown"> · {c.about}</span> : null}
        </span>
        {!c.lines.length ? null : short ? (
          <ul className="grid w-full gap-0.5 text-[13.5px]">
            {c.lines.map((l, i) => (
              <Line key={i} l={l} />
            ))}
          </ul>
        ) : (
          <details className="adm-fold">
            <summary className="!h-6">See all</summary>
            <ul>
              {c.lines.map((l, i) => (
                <Line key={i} l={l} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
