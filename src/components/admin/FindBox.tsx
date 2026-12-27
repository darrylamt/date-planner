"use client";

import { useEffect, useRef, useState } from "react";
import { AdminIcon } from "./AdminIcon";

/** A list that opens at the foot of a page or a panel is brought up to where it can be read. `rows` is how many it has, 0 when it is closed. */
export function useIntoView(rows: number) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (rows) list.current?.scrollIntoView({ block: "nearest" });
  }, [rows]);
  return list;
}

/**
 * A box that finds one of many as it is typed in, and hands it over: an
 * event, a photo, a place. Its rows can come when it is first opened, so a
 * page doesn't bring hundreds of names with it that nobody asks for.
 */
export function FindBox<T>({ rows, match, line, onPick, onOpen, onLeave, label, placeholder, none, least = 0, start, failed, disabled }: {
  /** null until they have come. */
  rows: T[] | null;
  match: (row: T, typed: string) => boolean;
  line: (row: T) => { key: string; name: string; more?: string };
  onPick: (row: T) => void;
  /** The first time it is opened: the moment to ask for the rows. */
  onOpen?: () => void;
  /** Closed without choosing. */
  onLeave?: () => void;
  label: string;
  placeholder: string;
  /** Said when nothing matches. */
  none: string;
  /** Letters to type before anything shows. At 0 the first few show at once. */
  least?: number;
  /** Open from the start, as a box is that something was just pressed to get. */
  start?: boolean;
  failed?: boolean;
  disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(Boolean(start));
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const asked = useRef(false);
  useEffect(() => {
    if (!open || asked.current) return;
    asked.current = true;
    onOpen?.();
  }, [open, onOpen]);

  const typed = query.trim();
  const hits = typed.length < least ? [] : (rows ?? []).filter((r) => !typed || match(r, typed)).slice(0, 10);
  const list = useIntoView(open ? hits.length : 0);
  const leave = () => {
    setOpen(false);
    onLeave?.();
  };
  const pick = (row: T) => {
    setOpen(false);
    setQuery("");
    setActive(0);
    onPick(row);
  };

  return (
    <div ref={box} className="relative" onBlur={(e) => !box.current?.contains(e.relatedTarget as Node | null) && leave()}>
      <input
        className="inp w-full"
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={open && typed.length >= least}
        aria-autocomplete="list"
        autoFocus={start}
        disabled={disabled}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, Math.min(a + (e.key === "ArrowDown" ? 1 : -1), hits.length - 1)));
          } else if (e.key === "Enter") {
            // Never sends the form it is in.
            e.preventDefault();
            if (hits[active]) pick(hits[active]);
          } else if (e.key === "Escape" && open) {
            // Closes the list, and not the panel it is in.
            e.preventDefault();
            e.stopPropagation();
            leave();
          }
        }}
      />
      {open && typed.length >= least ? (
        <div ref={list} className="adm-pop" role="listbox" aria-label={label}>
          {failed ? (
            <div className="adm-pop-say">That didn&apos;t load. Reload the page to try again.</div>
          ) : !rows ? (
            <div className="adm-pop-say">Looking…</div>
          ) : hits.length ? (
            hits.map((row, i) => {
              const { key, name, more } = line(row);
              return (
                // The press must not take the focus from the box, or the list closes under it (VenueBox).
                <button key={key} type="button" role="option" aria-selected={i === active} className="adm-pop-line" onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(row)}>
                  <span className="font-semibold">{name}</span>
                  {more ? <span className="text-[12.5px] text-mutedbrown">{more}</span> : null}
                </button>
              );
            })
          ) : (
            <div className="adm-pop-say">{none}</div>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** What was chosen in one, where the box was: press it to choose again. */
export function Found({ name, more, label, onChange, onClear }: { name: string; more?: string | null; label: string; onChange: () => void; onClear?: () => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className="inp flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={`${label}: ${name}. Change it`} onClick={onChange}>
        <span className="truncate font-semibold">{name}</span>
        {more ? <span className="shrink-0 text-[13px] text-mutedbrown">{more}</span> : null}
      </button>
      {onClear ? (
        <button type="button" className="adm-quiet !px-2" aria-label={`Take ${name} off`} onClick={onClear}>
          <AdminIcon name="x" size={15} />
        </button>
      ) : null}
    </div>
  );
}
