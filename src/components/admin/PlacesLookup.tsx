"use client";

import { useState } from "react";
import type { PlaceDetails, PlaceSummary } from "@/lib/places";
import { AdminIcon } from "./AdminIcon";
import { Help } from "./Help";

/**
 * Find a venue on Google and pull its facts in.
 *
 * This covers the tedious, error-prone half of a venue row, coordinates,
 * phone, address, whether it is still trading, from a source that cannot
 * invent them. The half Google has no opinion on (vibe tags, who it suits,
 * the menu) stays a human's job, which is a few clicks rather than research.
 *
 * Linking also stores the place id, which is what lets the nightly sweep ask
 * "is this still open?" without anyone remembering to wonder.
 */
export function PlacesLookup({
  initialName,
  linkedPlaceId,
  onApply,
}: {
  initialName: string;
  linkedPlaceId: string | null;
  onApply: (details: PlaceDetails) => void;
}) {
  const [query, setQuery] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlaceSummary[] | null>(null);
  /** A linked place has nothing to do here, so the box is folded away. */
  const [open, setOpen] = useState(!linkedPlaceId);

  async function post(body: unknown) {
    const res = await fetch("/api/admin/places", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Lookup failed.");
    return json;
  }

  async function search() {
    if (query.trim().length < 2) {
      setError("Type a venue name first.");
      return;
    }
    setBusy(true);
    setError(null);
    setResults(null);
    try {
      const json = await post({ action: "search", query: query.trim() });
      const found = json.results as PlaceSummary[];
      setResults(found);
      if (!found.length) setError("Google has no match for that name in Ghana. Try adding the town, like “Kayla City Kumasi”, or Google’s own spelling.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function choose(placeId: string) {
    setBusy(true);
    setError(null);
    try {
      const json = await post({ action: "details", placeId });
      onApply(json.details as PlaceDetails);
      setResults(null);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <div className="adm-card mb-6 flex flex-wrap items-center gap-3">
        <span className="badge b-ok">On Google</span>
        <span className="text-[14px] text-mutedbrown">We&apos;ll hear if it closes.</span>
        <button type="button" className="adm-quiet ml-auto" onClick={() => setOpen(true)}>
          <AdminIcon name="search" size={14} /> Look it up again
        </button>
      </div>
    );

  return (
    <div className="adm-drop mb-6">
      <div className="mb-2.5 flex items-center gap-2">
        <h2 className="adm-section-title">Find it on Google</h2>
        <Help about="finding it on Google" small>
          Fills in the name, area, phone, pin and opening hours. Once it is linked, we check every night that the place is still open.
        </Help>
        {linkedPlaceId ? null : <span className="badge b-stale">Not linked</span>}
      </div>
      <div className="flex gap-2">
        <input
          className="inp min-w-0 flex-1"
          aria-label="Venue name"
          placeholder="Venue name, and the town if it isn't Accra"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !busy) {
              e.preventDefault();
              void search();
            }
          }}
        />
        <button type="button" className={`${linkedPlaceId ? "btn2" : "btn"} !h-[38px] px-4`} disabled={busy} onClick={search}>
          {busy ? "Looking…" : "Search"}
        </button>
      </div>

      {error ? (
        <p className="mt-2.5 text-[13.5px] text-staletext" role="alert">
          {error}
        </p>
      ) : null}

      {results?.length ? (
        <div className="adm-list mt-3 bg-white">
          {results.map((r) => {
            const shut = r.businessStatus === "CLOSED_PERMANENTLY" ? "Closed" : r.businessStatus === "CLOSED_TEMPORARILY" ? "Closed for now" : null;
            return (
              <button key={r.id} type="button" disabled={busy} onClick={() => choose(r.id)} className="adm-row w-full text-left hover:bg-[var(--a-sunken)]">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{r.name}</span>
                  {r.primaryType ? <span className="ml-2 text-[12.5px] text-mutedbrown">{r.primaryType.replace(/_/g, " ")}</span> : null}
                  {shut ? <span className="badge b-stale ml-2">{shut}</span> : null}
                  <span className="block truncate text-[13px] text-mutedbrown">{r.address}</span>
                </span>
                <AdminIcon name="arrow" size={16} />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
