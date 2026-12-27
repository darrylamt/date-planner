"use client";

import { useEffect, useState } from "react";
import { guessVenue, menuCsv, readMenuFiles, type MenuReadResponse } from "@/lib/menuRead";
import { AdminIcon } from "./AdminIcon";

/**
 * Read a menu from photos, a PDF or an untidy spreadsheet (/api/ai/menu,
 * Gemini's free tier), and hand the importer a CSV to check.
 *
 * Files first, venue second: the reader reads the venue's name off the menu
 * and offers the match, which can be searched and changed before anything
 * happens. Nothing is written here. The CSV goes through the importer's own
 * check and preview, the same as a pasted one, so a misread price is seen
 * before it is saved, and changing the venue checks it again.
 */
export function MenuReaderPanel({
  venues,
  disabled,
  onCsv,
}: {
  venues: { id: string; name: string }[];
  disabled: boolean;
  /** The CSV, and what the reader wants said above the importer's own report. */
  onCsv: (csv: string, notes: string[]) => void | Promise<void>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<MenuReadResponse | null>(null);
  // One venue offered (its own menu page): already chosen.
  const [venue, setVenue] = useState(venues.length === 1 ? venues[0].name : "");

  const sorted = [...venues].sort((a, b) => a.name.localeCompare(b.name));
  const chosen = venues.find((v) => v.name.toLowerCase() === venue.trim().toLowerCase()) ?? null;
  const csv = read && chosen ? menuCsv(chosen.name, read.items) : null;

  // A venue settled on, or changed: the rows go to the importer's check under it.
  useEffect(() => {
    if (!read || !chosen || !csv) return;
    const unsure = read.items.filter((i) => i.unsure).map((i) => `${i.name} (GHS ${i.price_ghs})`);
    void onCsv(csv, [
      `Read ${read.items.length} item${read.items.length === 1 ? "" : "s"} with ${read.model} for ${chosen.name}. Check every price against the photo before importing.`,
      ...(unsure.length ? [`The reader wasn't sure of: ${unsure.join("; ")}.`] : []),
      ...(read.skipped.length ? [`Left out, no readable price: ${read.skipped.join("; ")}. Add them by hand if you know the price.`] : []),
      ...(read.chargesNotes.length
        ? [`The menu says: "${read.chargesNotes.join(" ")}" Add that to the venue's Details, under Price.`]
        : []),
      "",
    ]);
    // onCsv is the parent's and changes every render; the read and the venue are what matter.
  }, [read, chosen?.id]);

  async function doRead() {
    setBusy(true);
    setError(null);
    setRead(null);
    const r = await readMenuFiles(files);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setRead(r.data);
    // The name on the menu, matched to the catalogue, unless a venue is already chosen.
    if (!chosen) {
      const guess = r.data.venueName ? guessVenue(r.data.venueName, venues) : null;
      setVenue(guess?.name ?? "");
    }
  }

  return (
    <div className="adm-drop">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="mr-auto min-w-0">
          <h2 className="adm-section-title">Photos or a PDF of the menu</h2>
          <p className="text-[13.5px] text-mutedbrown">Up to 6 at a time. You check every price before it is saved.</p>
        </div>
        <label className={`${files.length ? "btn2" : "btn"} btnsm cursor-pointer`}>
          <AdminIcon name="camera" size={15} />
          {files.length ? `${files.length} chosen` : "Choose photos"}
          <input
            type="file"
            multiple
            accept="image/*,.pdf,application/pdf,.csv,text/csv,.txt"
            className="hidden"
            disabled={busy || disabled}
            onChange={(e) => {
              setFiles([...(e.target.files ?? [])].slice(0, 6));
              setRead(null);
              e.target.value = "";
            }}
          />
        </label>
        {files.length ? (
          <button type="button" className="btn btnsm" disabled={busy || disabled} onClick={() => void doRead()}>
            {busy ? "Reading the menu…" : read ? "Read again" : "Read the menu"}
          </button>
        ) : null}
      </div>

      {read ? (
        <div className="mt-4 border-t border-[var(--a-line)] pt-4">
          <div className="text-[14px]">
            <b>{read.items.length}</b> {read.items.length === 1 ? "dish" : "dishes"} read.{" "}
            {read.venueName ? <span className="text-mutedbrown">The menu says “{read.venueName}”.</span> : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            {venues.length > 1 ? (
              <>
                <input
                  className="inp w-full max-w-[320px]"
                  list="menu-reader-venues"
                  aria-label="Which venue is this menu for?"
                  placeholder="Which venue is it?"
                  value={venue}
                  disabled={busy || disabled}
                  onChange={(e) => setVenue(e.target.value)}
                />
                <datalist id="menu-reader-venues">
                  {sorted.map((v) => (
                    <option key={v.id} value={v.name} />
                  ))}
                </datalist>
                {chosen ? (
                  <span className="badge b-ok">{chosen.name}</span>
                ) : venue.trim() ? (
                  <span className="text-[13px] text-mutedbrown">Pick one from the list</span>
                ) : null}
              </>
            ) : null}
            {csv ? (
              <button
                type="button"
                className="adm-quiet"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
                  a.download = `${chosen!.name.replace(/[^\w-]+/g, "-").toLowerCase()}-menu.csv`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                Save as a spreadsheet
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-2 text-[13.5px] font-semibold text-staletext" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
