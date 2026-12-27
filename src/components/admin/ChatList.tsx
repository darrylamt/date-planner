"use client";

import type { Chat } from "@/lib/durobotStats";
import { fold } from "@/lib/fold";
import { AdminLink } from "./AdminLink";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { dateLabel } from "./dates";
import { Empty } from "./ui";

/**
 * What people asked Durobot, a line for each chat, newest first. Listed one
 * question at a time, half of them were "5" or "800/900": answers to
 * something Durobot had asked, which mean nothing on their own.
 */
export function ChatList({ rows }: { rows: Chat[] }) {
  const list = usePagedRows(rows, (c, needle) => fold(`${c.said.join(" ")} ${c.who}`).includes(needle), undefined, "chats");
  if (!rows.length) return <Empty icon="chat">Nobody asked anything in this time.</Empty>;
  const needle = fold(list.query.trim());
  return (
    <>
      {rows.length > 7 ? (
        <div className="mb-3">
          <SearchBox value={list.query} onChange={list.setQuery} placeholder="Words or a person" />
        </div>
      ) : null}
      {list.total ? (
        <div className="adm-list">
          {list.pageRows.map((c) => {
            // What was searched for comes first, or two lines could end before it.
            const hit = needle ? c.said.findIndex((s) => fold(s).includes(needle)) : 0;
            const first = c.said[Math.max(0, hit)];
            const rest = c.said.filter((_, i) => i !== Math.max(0, hit));
            return (
              <AdminLink key={c.id} href={`/admin/durobot/${c.id}`} className="adm-row !py-2.5 max-sm:!flex-col max-sm:!items-start max-sm:!gap-1 sm:!gap-5">
                <span className="line-clamp-2 min-w-0 flex-1 break-words text-[14.5px]">
                  <span className="font-semibold">{first}</span>
                  {rest.length ? <span className="text-mutedbrown"> · {rest.join(" · ")}</span> : null}
                </span>
                <span className="flex max-w-full shrink-0 gap-3 text-[13px] text-mutedbrown sm:w-[230px] sm:justify-end">
                  <span className="truncate">{c.who}</span>
                  <span className="whitespace-nowrap tabular-nums sm:w-[52px] sm:text-right">{dateLabel(c.at)}</span>
                </span>
              </AdminLink>
            );
          })}
        </div>
      ) : (
        <Empty icon="search">No chat matches &ldquo;{list.query}&rdquo;.</Empty>
      )}
      <Pager {...list.pager} unit="chats" />
    </>
  );
}
