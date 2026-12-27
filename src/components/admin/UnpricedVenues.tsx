"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MENU_ONLY_TYPES } from "@/lib/budget";
import { fold } from "@/lib/fold";
import { createClient } from "@/lib/supabase/client";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { CsvImporter } from "./CsvImporter";
import { Pills, useParam } from "./Pills";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { priceKnown } from "./priceKnown";
import { Bar, Empty } from "./ui";

export interface UnpricedRow {
  id: string;
  name: string;
  type: string;
  area: string;
  /** Switched off while it had no price; saving one switches it back on. */
  off: boolean;
  /** Plans in the last 30 days that used it at an estimate, with no menu (PlanInputs.estimates). */
  wanted: number;
  /** Dishes it has already, while marked "price unknown": the mark is all that keeps it out. */
  dishes: number;
  /** Marked "price unknown", which has to come off with whatever price is typed. */
  marked: boolean;
}

/**
 * What one person is buying, in words they would recognise on a plan.
 *
 * These become real menu_items rows, and a plan card lists them as things to
 * order. "Typical spend, per person" was honest bookkeeping and nonsense on a
 * card: somebody read an evening that told them to order two Typical Spends.
 * An admin can still type anything; this is only the starting point.
 */
const DEFAULT_LABEL: Record<string, string> = {
  activity: "Entry, per person",
  outdoor: "Entry, per person",
  lounge: "Drinks, per person",
  cafe: "Coffee and something, per person",
  dessert: "Dessert, per person",
  restaurant: "A meal, per person",
};

/** A place to eat is priced from its menu or not at all (budget.ts), so a figure per head would never reach a plan. */
const eats = (r: UnpricedRow) => MENU_ONLY_TYPES.has(r.type);

const FILTERS: { id: string; label: string; test: (r: UnpricedRow) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "ready", label: "Has a menu", test: (r) => r.dishes > 0 },
  { id: "wanted", label: "Used in plans", test: (r) => r.wanted > 0 },
  { id: "menu", label: "Needs a menu", test: (r) => eats(r) && !r.dishes },
  { id: "price", label: "Needs a price", test: (r) => !eats(r) && !r.dishes },
  { id: "off", label: "Switched off", test: (r) => r.off },
];

/**
 * Places with no price, each fixed on its own line: a menu for somewhere to
 * eat, what one person pays anywhere else.
 */
export function UnpricedVenues({ rows }: { rows: UnpricedRow[] }) {
  const [picked, pick] = useParam("show", "all");
  const [area, setArea] = useParam("area", "");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const here = useMemo(() => (area ? rows.filter((r) => r.area === area) : rows), [rows, area]);
  const list = usePagedRows(useMemo(() => here.filter(filter.test), [here, filter]), (r, needle) => fold(`${r.name} ${r.area} ${r.type}`).includes(needle));

  return (
    <>
      <Bar>
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Name, area or type" />
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: here.filter(f.test).length }))}
          current={filter.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
        {area ? (
          <button type="button" className="adm-pill" aria-pressed="true" onClick={() => setArea("")} aria-label={`Only ${area}. Show every area`}>
            {area} <AdminIcon name="x" size={14} />
          </button>
        ) : null}
      </Bar>
      {list.total ? (
        <div className="adm-list">
          {list.pageRows.map((r) => (
            <PriceLine key={r.id} row={r} />
          ))}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `Nothing here matches “${list.query}”.` : "Everywhere has a price."}</Empty>
      )}
      <Pager {...list.pager} unit="places" />
    </>
  );
}

function PriceLine({ row: r }: { row: UnpricedRow }) {
  const router = useRouter();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [label, setLabel] = useState(DEFAULT_LABEL[r.type] ?? "Entry, per person");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Its menu goes in right here (owner, 8 Dec 2026: no leaving the queue). */
  const [adding, setAdding] = useState(false);

  async function save(work: () => Promise<string | null | undefined>) {
    setBusy(true);
    setError(null);
    const problem = await work().catch((e: { message?: string }) => e?.message ?? "That didn't save.");
    setBusy(false);
    if (problem) setError(problem);
    else router.refresh();
  }

  /*
   * A range is taken, and the top of it is the price used: a plan promises to
   * stay inside the budget, and budgeting from the bottom would break that on
   * exactly the days somebody pays the top. The range itself goes in the note.
   */
  const savePrice = () =>
    save(async () => {
      const low = Number(from);
      const high = to.trim() ? Number(to) : null;
      if (!(low > 0)) return "Type what one person pays.";
      if (high !== null && !(high >= low)) return "The second price should be the higher one.";
      const price = high ?? low;
      const db = createClient();
      const item = await db.from("menu_items").insert({
        venue_id: r.id,
        name: label.trim() || "Entry, per person",
        category: "other",
        price_ghs: price,
        notes: high !== null && high !== low ? `Ranges GHS ${low}–${high} per person` : null,
      });
      if (item.error) return item.error.message;
      // The figure for one person as well, which the first look at a budget reads before any menu.
      const venue = await db
        .from("venues")
        .update({ avg_cost_per_person_ghs: price, ...(r.marked ? { price_source: "menu" } : {}), ...(r.off ? { is_active: true } : {}) })
        .eq("id", r.id);
      return venue.error?.message;
    });

  return (
    <div className="adm-line">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-3">
        <div className="min-w-[210px] flex-1">
          <AdminLink href={`/admin/menu/${r.id}`} className="font-semibold hover:underline">
            {r.name}
          </AdminLink>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-mutedbrown">
            {r.area} · {r.type[0].toUpperCase() + r.type.slice(1)}
            {r.wanted ? <span className="badge b-ok">Used in {r.wanted === 1 ? "1 plan" : `${r.wanted} plans`}</span> : null}
            {r.off ? <span className="badge b-off">Switched off</span> : null}
          </div>
        </div>
        {r.dishes ? (
          <>
            <span className="text-[13.5px] text-mutedbrown">
              {r.dishes} {r.dishes === 1 ? "dish" : "dishes"}, marked “price unknown”
            </span>
            <button type="button" className="btn btnsm" disabled={busy} onClick={() => void save(() => priceKnown(createClient(), [r.id]))}>
              Use its menu
            </button>
          </>
        ) : eats(r) ? (
          <button type="button" className="btn2 btnsm" aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
            <AdminIcon name={adding ? "x" : "camera"} size={15} /> {adding ? "Close" : "Add its menu"}
          </button>
        ) : (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void savePrice();
            }}
          >
            <label className="adm-price">
              <span>GHS</span>
              <input inputMode="decimal" aria-label={`What one person pays at ${r.name}, GHS`} value={from} onChange={(e) => setFrom(e.target.value.replace(/[^\d.]/g, ""))} />
            </label>
            <span className="text-[13px] text-mutedbrown">to</span>
            <label className="adm-price !w-[92px]">
              <input inputMode="decimal" placeholder="same" aria-label={`The most one person pays at ${r.name}, GHS, if it varies`} value={to} onChange={(e) => setTo(e.target.value.replace(/[^\d.]/g, ""))} />
            </label>
            <input className="inp !h-9 w-[210px]" aria-label="Shown on the plan as" value={label} onChange={(e) => setLabel(e.target.value)} />
            <button className="btn btnsm" disabled={busy || !from.trim()}>
              Save
            </button>
          </form>
        )}
      </div>
      {error ? (
        <p role="alert" className="px-3.5 pb-3 text-[13px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
      {adding ? (
        <div className="border-t border-[var(--a-line-soft)] p-4">
          {/* The same importer as the menu's own page, for this place only: photos, a PDF, a file or pasted rows. */}
          <CsvImporter areas={[]} venues={[]} onlyVenue={{ id: r.id, name: r.name }} />
        </div>
      ) : null}
    </div>
  );
}
