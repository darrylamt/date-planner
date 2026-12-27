"use client";

import { useCallback } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A choice kept in the page's address, so a link can open the page already
 * filtered and Back undoes nothing by surprise. Changed in the browser alone:
 * the rows are already here, and asking the server for the same page again to
 * hide some of them was most of a second a press.
 */
export function useParam(name: string, fallback: string): [string, (next: string) => void] {
  const params = useSearchParams();
  const path = usePathname();
  const set = useCallback(
    (next: string) => {
      const q = new URLSearchParams(window.location.search);
      if (next === fallback) q.delete(name);
      else q.set(name, next);
      window.history.replaceState(null, "", `${path}${q.size ? `?${q}` : ""}`);
    },
    [name, fallback, path]
  );
  return [params.get(name) ?? fallback, set];
}

/** Filters for a list already on the page. One with nothing behind it is left out. */
export function Pills({ options, current, onPick, label = "Show" }: { options: { id: string; label: string; n?: number }[]; current: string; onPick: (id: string) => void; label?: string }) {
  const shown = options.filter((o, i) => i === 0 || o.id === current || o.n !== 0);
  if (shown.length < 2) return null;
  return (
    <div className="adm-pills" role="group" aria-label={label}>
      {shown.map((o) => (
        <button key={o.id} type="button" className="adm-pill" aria-pressed={o.id === current} onClick={() => onPick(o.id)}>
          {o.label}
          {o.n === undefined ? null : <b>{o.n.toLocaleString("en-GB")}</b>}
        </button>
      ))}
    </div>
  );
}

/** One of two or three, on the page: the switch, as buttons. */
export function Seg({ options, current, onPick, label }: { options: { id: string; label: string; n?: number }[]; current: string; onPick: (id: string) => void; label: string }) {
  return (
    <div className="adm-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === current} onClick={() => onPick(o.id)}>
          {o.label}
          {o.n === undefined ? null : <b>{o.n.toLocaleString("en-GB")}</b>}
        </button>
      ))}
    </div>
  );
}
