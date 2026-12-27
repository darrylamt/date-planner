import Link from "next/link";
import { AdminIcon, type IconName } from "./AdminIcon";

/**
 * The few pieces every admin page is made of (27 Dec 2026), so a filter, a
 * switch, a number and an empty list look and behave the same on all of
 * them. Each page used to bring its own.
 */

/** The first row of a page: what it is searched and filtered by, then the thing to press. */
export function Bar({ children, end }: { children?: React.ReactNode; end?: React.ReactNode }) {
  return (
    <div className="adm-bar">
      {children}
      {end ? <div className="adm-bar-end">{end}</div> : null}
    </div>
  );
}

/** Nothing here. `icon` is a tick unless there is nothing to be pleased about. */
export function Empty({ children, icon = "check" }: { children: React.ReactNode; icon?: IconName }) {
  return (
    <div className="adm-empty">
      <span>
        <AdminIcon name={icon} size={16} />
      </span>
      <span>{children}</span>
    </div>
  );
}

/** One of a few, as links: a page keeps its choice in its address. */
export function Switch({ options, current, label }: { options: { key: string; label: string; href: string; n?: number }[]; current: string; label: string }) {
  return (
    <div className="adm-seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <Link key={o.key} href={o.href} prefetch={false} scroll={false} role="tab" aria-selected={o.key === current}>
          {o.label}
          {o.n === undefined ? null : <b>{o.n.toLocaleString("en-GB")}</b>}
        </Link>
      ))}
    </div>
  );
}

/**
 * One number with its name. `change` is how far it moved since the window
 * before. Up is good, unless `fewer` says the opposite.
 */
export function Stat({ label, value, note, change, unit = "", href, fewer }: { label: string; value: number | string; note?: React.ReactNode; change?: number | null; unit?: string; href?: string; fewer?: boolean }) {
  const body = (
    <>
      <div className="text-[13px] font-semibold text-mutedbrown">{label}</div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5">
        <span className="adm-num text-ink">{typeof value === "number" ? value.toLocaleString("en-GB") : value}</span>
        {change ? (
          <span className="adm-change" data-way={change > 0 === !fewer ? "up" : "down"}>
            {change > 0 ? "▲" : "▼"} {Math.abs(change).toLocaleString("en-GB")}
            {unit}
          </span>
        ) : null}
      </div>
      {note ? <div className="mt-1 text-[12.5px] text-mutedbrown">{note}</div> : null}
    </>
  );
  return href ? (
    <Link href={href} prefetch={false} className="adm-tile block">
      {body}
    </Link>
  ) : (
    <div className="adm-tile block">{body}</div>
  );
}

/** A page whose table has not been made in the database yet. */
export function NeedsMigration({ file }: { file: string }) {
  return (
    <Empty icon="alert">
      This page needs <b>{file}</b>. Paste it into the Supabase SQL editor, run it, and reload.
    </Empty>
  );
}
