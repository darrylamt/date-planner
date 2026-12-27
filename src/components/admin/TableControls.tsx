"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { setGoing } from "./adminLive";

/**
 * Search and paging for the admin tables.
 *
 * A page of rows at a time. The catalogue is the thing these screens exist to
 * keep honest, and a six-hundred-row menu rendered in one go is a screen
 * nobody reads: you scroll past the row you wanted, and the header scrolls
 * away with it. Paging also keeps the page cheap on a phone.
 *
 * One hook and one pager rather than each table growing its own, because eight
 * tables with eight slightly different notions of "next" is how the Back
 * button ends up disabled on one screen and missing on another.
 */
export const ADMIN_PAGE_SIZE = 20;

/**
 * Which slice of the rows to show.
 *
 * Pulled out as a pure function so the awkward part can be tested without
 * rendering anything. The page is derived and clamped rather than stored,
 * which is the point: approving the last pending phone, or typing a search
 * that narrows eleven rows to three, would otherwise leave the view on a page
 * that no longer exists, showing an empty table with no obvious way back.
 */
export function pageWindow(
  total: number,
  requestedPage: number,
  pageSize: number
): { page: number; pageCount: number; start: number } {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(Math.floor(requestedPage) || 0, 0), pageCount - 1);
  return { page, pageCount, start: page * pageSize };
}

/**
 * What each list was searched for and which page it was on, so opening a row
 * and coming back finds it as it was. Kept only while the browser stays in the
 * admin, and only ever written by a click or a key: on the server it is empty,
 * so nothing is shared between people and nothing jumps as the page wakes up.
 */
const left = new Map<string, { query: string; page: number }>();

export function usePagedRows<T>(
  rows: T[],
  matches?: (row: T, needle: string) => boolean,
  pageSize: number = ADMIN_PAGE_SIZE,
  /** Tells two lists on one page apart. */
  name = "",
  /** What to search for to begin with, from a link that asked for it. */
  first = ""
) {
  const key = `${usePathname()}#${name}`;
  const [query, setQuery] = useState(() => first || (left.get(key)?.query ?? ""));
  const [requestedPage, setRequestedPage] = useState(() => left.get(key)?.page ?? 0);

  const needle = fold(query.trim());
  const filtered = needle && matches ? rows.filter((r) => matches(r, needle)) : rows;

  const { page, pageCount, start } = pageWindow(filtered.length, requestedPage, pageSize);
  const pageRows = filtered.slice(start, start + pageSize);

  const goTo = (next: number) => {
    setRequestedPage(next);
    left.set(key, { query, page: next });
  };

  return {
    query,
    /** Typing always returns to the first page; page 4 of a new search is nowhere. */
    setQuery: (next: string) => {
      setQuery(next);
      setRequestedPage(0);
      left.set(key, { query: next, page: 0 });
    },
    page,
    pageCount,
    start,
    pageRows,
    /** Rows matching the search, across all pages. */
    total: filtered.length,
    /** Rows before the search, so a table can say what was filtered out. */
    totalUnfiltered: rows.length,
    goTo,
    /** For <Pager {...list.pager} unit="venues" />. */
    pager: { page, pageCount, start, count: pageRows.length, total: filtered.length, onGoTo: goTo },
  };
}

/** The one search box. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (next: string) => void; placeholder: string }) {
  return (
    <label className="adm-find">
      <AdminIcon name="search" size={16} />
      <input className="inp" type="search" placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Pager({
  page,
  pageCount,
  start,
  count,
  total,
  unit,
  onGoTo,
}: {
  page: number;
  pageCount: number;
  start: number;
  /** Rows on this page, which is fewer than the page size on the last one. */
  count: number;
  total: number;
  unit: string;
  onGoTo: (page: number) => void;
}) {
  if (!total) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-mutedbrown">
      <span>{pageCount === 1 ? `${total.toLocaleString("en-GB")} ${unit}` : `${start + 1}–${start + count} of ${total.toLocaleString("en-GB")} ${unit}`}</span>
      {/* Buttons only when there is somewhere to go. */}
      {pageCount > 1 ? (
        <div className="flex items-center gap-2">
          <button type="button" className="btn2 btnsm" disabled={page === 0} onClick={() => onGoTo(page - 1)}>
            Back
          </button>
          <span className="px-1 tabular-nums">
            {page + 1} / {pageCount}
          </span>
          <button type="button" className="btn2 btnsm" disabled={page >= pageCount - 1} onClick={() => onGoTo(page + 1)}>
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The box a table sits in: only the table scrolls sideways on a phone, never the page. */
export function TableBox({ children }: { children: ReactNode }) {
  return <div className="adm-table">{children}</div>;
}

/**
 * A row that opens something, wherever it is pressed. Its name should still
 * be a link inside it, for the keyboard and for opening in a new tab.
 */
export function LinkRow({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return (
    <tr
      className={`adm-linkrow ${className}`}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") timer.current = setTimeout(() => router.prefetch(href, { kind: "temporary" as PrefetchKind }), 90);
      }}
      onPointerLeave={() => void (timer.current && clearTimeout(timer.current))}
      onClick={(e) => {
        // A link, a button or a box in the row does its own thing, and so does copying some of its text.
        if (e.defaultPrevented || (e.target as HTMLElement).closest("a, button, input, select, textarea, label, summary") || window.getSelection()?.toString()) return;
        if (e.metaKey || e.ctrlKey) return void window.open(href, "_blank");
        setGoing(href.split("?")[0]);
        router.push(href);
      }}
    >
      {children}
    </tr>
  );
}

/** A row that opens a panel over the list. Its name should still be a button inside it, for the keyboard. */
export function OpenRow({ onOpen, children, className = "" }: { onOpen: () => void; children: ReactNode; className?: string }) {
  return (
    <tr
      className={`adm-linkrow ${className}`}
      onClick={(e) => {
        if (e.defaultPrevented || (e.target as HTMLElement).closest("a, button, input, select, textarea, label, summary") || window.getSelection()?.toString()) return;
        onOpen();
      }}
    >
      {children}
    </tr>
  );
}
