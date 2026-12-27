"use client";

import type { ReactNode } from "react";
import { fold } from "@/lib/fold";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { Empty } from "./ui";

export interface TableRow {
  id: string;
  /** The words its search looks in. */
  find?: string;
  /** Where pressing it goes. Its name should still be a link inside it. */
  href?: string;
  cells: ReactNode;
}

/**
 * A table to read, a page at a time, with a search when it is long. The rows
 * arrive already drawn, so a server page can hand them over. For things that
 * are changed from their list, use Records.
 */
export function PagedTable({
  head,
  rows,
  search,
  empty = "Nothing here.",
  name = "",
  unit = "",
}: {
  /** The header row's cells. */
  head: ReactNode;
  rows: TableRow[];
  /** What the search box says while it is empty. Without it there is none. */
  search?: string;
  empty?: string;
  /** Tells it from another table on the same page. */
  name?: string;
  /** What a row is, for "1–20 of 45 places". */
  unit?: string;
}) {
  const list = usePagedRows(rows, (r, needle) => fold(r.find ?? "").includes(needle), undefined, name);
  if (!rows.length) return <Empty icon="list">{empty}</Empty>;
  return (
    <div className="min-w-0">
      {search && rows.length > 7 ? (
        <div className="mb-3">
          <SearchBox value={list.query} onChange={list.setQuery} placeholder={search} />
        </div>
      ) : null}
      {list.total ? (
        <TableBox>
          <table className="tbl w-full">
            <thead>
              <tr>{head}</tr>
            </thead>
            <tbody>
              {list.pageRows.map((r) =>
                r.href ? (
                  <LinkRow key={r.id} href={r.href}>
                    {r.cells}
                  </LinkRow>
                ) : (
                  <tr key={r.id}>{r.cells}</tr>
                )
              )}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon="search">Nothing here matches &ldquo;{list.query}&rdquo;.</Empty>
      )}
      <Pager {...list.pager} unit={unit} />
    </div>
  );
}
