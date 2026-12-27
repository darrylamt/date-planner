"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fold } from "@/lib/fold";
import type { PlaceSummary } from "@/lib/places";
import type { PlacedVenue } from "@/lib/venueFromPlace";
import { AdminIcon } from "./AdminIcon";
import { addVenueName, venueNames } from "./adminLive";
import type { PaletteVenue } from "./CommandPalette";
import { useIntoView } from "./FindBox";

/** A chosen venue, with what a form needs of it. */
export interface Place {
  id: string;
  name: string;
  area: string | null;
  area_id: string;
}

/** In half the names in Accra, so finding one says nothing about which place is meant. */
const COMMON_WORDS = new Set("the and restaurant bar lounge hotel house guest club beach centre center hall park city grounds accra ghana east west north south road street avenue".split(" "));
const wordsOf = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

async function ask<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "That didn't work.");
  return json as T;
}

/**
 * Which venue: typed and pressed, or found on Google and added, in one box.
 *
 * The names are asked for when a box is first opened and kept for the visit.
 * Every page that needed a venue used to bring all thousand of them with it,
 * and adding one from Google was a second box underneath.
 */
export function VenueBox({ value, onChange, start = "", near, label = "Venue", keep }: {
  value: Place | null;
  onChange: (v: Place | null) => void;
  /** Typed in already when the box is opened: the place a listing names. */
  start?: string;
  /** Said to Google as well as the name: a street, a town. */
  near?: string | null;
  label?: string;
  /** Can be changed, never emptied: something beside it does that. */
  keep?: boolean;
}) {
  // "Local Vibes, East Legon, Accra" is looked for as Local Vibes, and the rest is said to Google.
  const [first, ...rest] = start.split(",").map((s) => s.trim());
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState<PaletteVenue[] | null>(null);
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<PlaceSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { hits, near: close } = useMemo(() => {
    const words = wordsOf(query);
    if (!words.length || !all) return { hits: [] as PaletteVenue[], near: false };
    // Places to stay are for trips: no plan ever goes to an event at one (eventPlanStatus.ts).
    const rows = all.filter((v) => !v.stay).map((v) => ({ v, name: wordsOf(v.name).join(" "), hay: wordsOf(`${v.name} ${v.area ?? ""}`).join(" ") }));
    const exact = rows
      .filter((r) => words.every((w) => r.hay.includes(w)))
      .sort((a, b) => Number(!a.name.startsWith(words[0])) - Number(!b.name.startsWith(words[0])) || a.v.name.localeCompare(b.v.name));
    if (exact.length) return { hits: exact.slice(0, 10).map((r) => r.v), near: false };
    // Nothing has every word: the nearest names, so a second copy of a place we have isn't made from Google.
    const telling = words.filter((w) => w.length > 3 && !COMMON_WORDS.has(w));
    const some = rows
      .map((r) => ({ r, n: telling.filter((w) => r.name.includes(w)).length }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n || a.r.v.name.length - b.r.v.name.length);
    return { hits: some.slice(0, 5).map((x) => x.r.v), near: true };
  }, [query, all]);

  // Asked for once a box is open, however it came to be.
  useEffect(() => {
    if (open && !all) void venueNames().then(setAll);
  }, [open, all]);

  const typed = query.trim().length > 1;
  const list = useIntoView(open && typed ? hits.length + (found?.length ?? 0) + 1 : 0);

  function openUp() {
    setOpen(true);
    if (!query && first) setQuery(first);
  }
  function choose(v: Place | null) {
    onChange(v);
    setOpen(false);
    setQuery("");
    setFound(null);
    setError(null);
  }
  async function work(what: () => Promise<void>) {
    setBusy(true);
    setError(null);
    await what().catch((e: Error) => setError(e.message));
    setBusy(false);
  }
  const searchGoogle = () =>
    work(async () => {
      const q = [query.trim(), ...(query.trim() === first ? [...rest, near] : [])].filter(Boolean).join(", ");
      const { results } = await ask<{ results: PlaceSummary[] }>("/api/admin/places", { action: "search", query: q });
      if (results.length) setFound(results);
      else setError("Google has no match in Ghana. Try the name with its town.");
    });
  const addFromGoogle = (id: string) =>
    work(async () => {
      const { venue: v } = await ask<{ venue: PlacedVenue }>("/api/admin/venues/from-place", { placeId: id });
      addVenueName({ id: v.id, name: v.name, area: v.area_name || null, area_id: v.area_id, active: true });
      choose({ id: v.id, name: v.name, area: v.area_name || null, area_id: v.area_id });
    });

  if (value && !open)
    return (
      <div className="flex items-center gap-1.5">
        <button type="button" className="inp flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={`${label}: ${value.name}. Change it`} onClick={openUp}>
          <span className="truncate font-semibold">{value.name}</span>
          {value.area ? <span className="truncate text-[13px] text-mutedbrown">{value.area}</span> : null}
        </button>
        {keep ? null : (
          <button type="button" className="adm-quiet !px-2" aria-label={`Take ${value.name} off`} onClick={() => choose(null)}>
            <AdminIcon name="x" size={15} />
          </button>
        )}
      </div>
    );

  return (
    <div ref={box} className="relative" onBlur={(e) => !box.current?.contains(e.relatedTarget as Node | null) && setOpen(false)}>
      <input
        className="inp w-full"
        placeholder={first || "Type its name"}
        aria-label={label}
        value={query}
        autoFocus={open}
        role="combobox"
        aria-expanded={open && typed}
        aria-autocomplete="list"
        onFocus={openUp}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setFound(null);
          setError(null);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, Math.min(a + (e.key === "ArrowDown" ? 1 : -1), hits.length - 1)));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (hits[active] && !close) choose(hits[active]);
          } else if (e.key === "Escape" && open) {
            // Closes the list, and not the panel it is in.
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && typed ? (
        <div ref={list} className="adm-pop" role="listbox" aria-label={label}>
          {found ? (
            <>
              <div className="adm-pop-say">On Google. Press one to add it.</div>
              {found.map((r) => (
                <Line key={r.id} disabled={busy} onPick={() => void addFromGoogle(r.id)} name={r.name} more={r.address} />
              ))}
            </>
          ) : !all ? (
            <div className="adm-pop-say">Looking…</div>
          ) : (
            <>
              {close && hits.length ? <div className="adm-pop-say">None with that name. Is it one of these?</div> : null}
              {hits.map((v, i) => (
                <Line key={v.id} lit={!close && i === active} onPick={() => choose(v)} name={v.name} more={[v.area, v.active ? null : "switched off"].filter(Boolean).join(" · ")} />
              ))}
              <button type="button" className="adm-pop-last" disabled={busy} onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()} onClick={() => void searchGoogle()}>
                <AdminIcon name="search" size={15} /> {busy ? "Looking on Google…" : hits.length ? "Not here? Look on Google" : `Look for “${query.trim()}” on Google`}
              </button>
            </>
          )}
          {error ? (
            <div className="adm-pop-say !text-staletext" role="alert">
              {error}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/*
 * The press must not take the focus from the box (owner, 8 Dec 2026: a tap
 * didn't select). Safari and phones don't focus a pressed button, so the box
 * saw nothing inside it, closed the list, and the press landed on nothing.
 */
function Line({ name, more, lit, disabled, onPick }: { name: string; more?: string | null; lit?: boolean; disabled?: boolean; onPick: () => void }) {
  return (
    <button type="button" role="option" aria-selected={Boolean(lit)} className="adm-pop-line" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()} onClick={onPick}>
      <span className="font-semibold">{name}</span>
      {more ? <span className="text-[12.5px] text-mutedbrown">{more}</span> : null}
    </button>
  );
}
