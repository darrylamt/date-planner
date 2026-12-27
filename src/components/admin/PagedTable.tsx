"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ADMIN_PAGE_SIZE, Pager, TableBox } from "./TableControls";
import { Empty } from "./ui";

/**
 * A table shown a page at a time, so a long list is not one long scroll.
 *
 * The rows arrive already drawn (a server page can hand them over), and only
 * the page being looked at is shown. Changing the rows (a search) goes back
 * to the first page.
 */
export function PagedTable({
  head,
  rows,
  pageSize = ADMIN_PAGE_SIZE,
  empty = "Nothing here.",
  minWidth,
  unit = "",
}: {
  /** The header row's cells. */
  head: ReactNode;
  rows: ReactNode[];
  pageSize?: number;
  empty?: string;
  /** Wider than a phone: the table scrolls sideways inside its box. */
  minWidth?: number;
  /** What a row is, for "1–20 of 45 places". */
  unit?: string;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => setPage(0), [rows.length]);
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * pageSize, at * pageSize + pageSize);

  if (!rows.length) return <Empty>{empty}</Empty>;

  return (
    <div>
      <TableBox>
        <table className="tbl w-full" style={minWidth ? { minWidth } : undefined}>
          <thead>
            <tr>{head}</tr>
          </thead>
          <tbody>{shown}</tbody>
        </table>
      </TableBox>
      {pages > 1 ? <Pager page={at} pageCount={pages} start={at * pageSize} count={shown.length} total={rows.length} unit={unit} onGoTo={setPage} /> : null}
    </div>
  );
}
