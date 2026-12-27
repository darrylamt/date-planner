"use client";

import { useEffect, useRef, useState } from "react";
import { fold } from "@/lib/fold";
import { AdminLink } from "./AdminLink";
import { Field } from "./Field";
import { Pills } from "./Pills";
import { askFor } from "./Records";
import { SaveBar } from "./SaveBar";
import { Bar, Empty } from "./ui";

/** What Google is asked for, as Plans' "What to add next" names them (COVERAGE_KINDS). */
const KINDS = ["restaurants", "bars", "cafes", "lounges", "dessert shops", "things to do", "parks", "art galleries", "bowling", "padel courts"];

interface Found {
  id: string;
  name: string;
  address: string;
  businessStatus: string | null;
  primaryType: string | null;
  types: string[];
  lat: number | null;
  lng: number | null;
  priceLevel: string | null;
  rating: number | null;
  ratingCount: number | null;
  /** The neighbourhood it goes under, from its address, and whether there is one yet. */
  area: string | null;
  areaKnown: boolean;
  /** We have it. */
  already: boolean;
  /** We have one by that name somewhere else: the area it is in. */
  branch: string | null;
}

interface Search {
  what: string;
  town: string;
  area: string;
  results: Found[] | null;
  /** The parts of town the search of all of it turned up. */
  hoods: { name: string; count: number }[];
  /** Added since: Google's id, and ours. */
  added: Record<string, string>;
}

/** The last search, so opening a place that was added and coming back doesn't lose the others. */
let last: Search | null = null;

const isShut = (r: Found) => r.businessStatus === "CLOSED_PERMANENTLY" || r.businessStatus === "CLOSED_TEMPORARILY";
const named = (kind: string) => kind[0].toUpperCase() + kind.slice(1);

/**
 * Find places in a town and add the ones that belong. What is added has no
 * price and no menu, because Google knows a place exists but not what an
 * evening there costs, so it waits on No price until somebody gives it one.
 */
export function Discover({ areas, towns, start }: { areas: { name: string; town: string }[]; towns: string[]; start: { area?: string; what?: string } }) {
  const asked = Boolean(start.area && start.what);
  const [s, setS] = useState<Search>(() => {
    if (last && !asked) return last;
    const area = areas.find((a) => a.name === start.area);
    return { what: KINDS.find((k) => k === start.what) ?? KINDS[0], town: area?.town ?? "Accra", area: area?.name ?? "", results: null, hoods: [], added: {} };
  });
  const set = (patch: Partial<Search>) => setS((cur) => (last = { ...cur, ...patch }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [show, setShow] = useState("new");

  const here = areas.filter((a) => fold(a.town) === fold(s.town.trim()));

  async function search(area = s.area) {
    if (s.town.trim().length < 2) return setError("Choose a town first.");
    setBusy(true);
    setError(null);
    setTicked(new Set());
    setFailed({});
    setShow("new");
    set({ area, results: null, added: {} });
    const got = await askFor<{ town: string; results: Found[]; hoods: Search["hoods"] }>("/api/admin/discover", { action: "search", what: s.what, city: s.town.trim(), area: area.trim() }).catch(() => ({ error: "That didn't work. Check the connection.", data: null }));
    setBusy(false);
    if (got.error !== null || !got.data) return setError(got.error);
    // Looking closer at one part of town keeps the others there to press.
    set({ town: got.data.town, results: got.data.results, ...(area.trim() ? {} : { hoods: got.data.hoods }) });
  }

  /* Sent here from Plans with both named, the search is what was asked for. Once: development runs effects twice. */
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !asked) return;
    started.current = true;
    void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const results = s.results ?? [];
  const views = [
    { id: "new", label: "New", on: (r: Found) => !r.already && !isShut(r) },
    { id: "have", label: "Already here", on: (r: Found) => r.already },
    { id: "shut", label: "Closed", on: (r: Found) => !r.already && isShut(r) },
  ];
  const view = views.find((v) => v.id === show) ?? views[0];
  const rows = results.filter(view.on);
  const open = results.filter((r) => views[0].on(r) && !s.added[r.id]);

  async function add() {
    const chosen = open.filter((r) => ticked.has(r.id));
    setBusy(true);
    setError(null);
    const got = await askFor<{ added: { place: string; venue: string }[]; failed: { place: string; error: string }[] }>("/api/admin/discover", {
      action: "add",
      city: s.town.trim(),
      area: s.area.trim(),
      places: chosen.map(({ id, name, address, lat, lng, priceLevel, rating, ratingCount, primaryType, types, area }) => ({ id, name, address, lat, lng, priceLevel, rating, ratingCount, primaryType, types, area })),
    }).catch(() => ({ error: "That didn't work. Check the connection.", data: null }));
    setBusy(false);
    if (got.error !== null || !got.data) return setError(got.error);
    const now = got.data.added;
    set({ added: { ...s.added, ...Object.fromEntries(now.map((a) => [a.place, a.venue])) } });
    setFailed(Object.fromEntries(got.data.failed.map((f) => [f.place, f.error])));
    setTicked(new Set(got.data.failed.map((f) => f.place)));
    if (got.data.failed.length) setError(`${got.data.failed.length === 1 ? "One" : got.data.failed.length} couldn't be added.`);
  }

  return (
    <>
      <form
        className="mb-5 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Field label="What">
          <select className="inp" value={s.what} onChange={(e) => set({ what: e.target.value })}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {named(k)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Town">
          <input className="inp" list="find-towns" value={s.town} onChange={(e) => set({ town: e.target.value, area: "", hoods: [] })} />
        </Field>
        <Field label="Area">
          <input className="inp" list="find-areas" placeholder="All of it" value={s.area} onChange={(e) => set({ area: e.target.value })} />
        </Field>
        <button type="submit" className="btn !h-[38px] px-6" disabled={busy}>
          {busy && !s.results ? "Searching…" : "Search"}
        </button>
        <datalist id="find-towns">
          {towns.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <datalist id="find-areas">
          {here.map((a) => (
            <option key={a.name} value={a.name} />
          ))}
        </datalist>
      </form>

      {s.hoods.length > 1 ? (
        <div className="mb-4">
          <Pills
            label="Part of town"
            options={[{ id: "", label: `All of ${s.town}` }, ...s.hoods.map((h) => ({ id: h.name, label: h.name, n: h.count }))]}
            current={s.area}
            onPick={(area) => void search(area)}
          />
        </div>
      ) : null}

      {s.results ? (
        <>
          <Bar
            end={
              view.id === "new" && open.length > 1 ? (
                <button type="button" className="btn2 btnsm" onClick={() => setTicked(ticked.size === open.length ? new Set() : new Set(open.map((r) => r.id)))}>
                  {ticked.size === open.length ? "Untick all" : `Tick all ${open.length}`}
                </button>
              ) : null
            }
          >
            <Pills options={views.map((v) => ({ id: v.id, label: v.label, n: v.id === "new" ? open.length : results.filter(v.on).length }))} current={view.id} onPick={setShow} />
          </Bar>
          {rows.length ? (
            <div className="adm-list">
              {rows.map((r) => (
                <FoundLine
                  key={r.id}
                  row={r}
                  venue={s.added[r.id]}
                  problem={failed[r.id]}
                  ticked={ticked.has(r.id)}
                  onTick={
                    view.id === "new"
                      ? (on) => {
                          const next = new Set(ticked);
                          if (on) next.add(r.id);
                          else next.delete(r.id);
                          setTicked(next);
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          ) : (
            <Empty icon={results.length ? "check" : "search"}>{results.length ? "We have all of them already." : "Google found nothing there."}</Empty>
          )}
        </>
      ) : null}
      {ticked.size || error ? (
        <SaveBar error={error}>
          {ticked.size ? (
            <button type="button" className="btn btnsm px-7" disabled={busy} onClick={() => void add()}>
              Add {ticked.size === 1 ? "1 place" : `${ticked.size} places`}
            </button>
          ) : null}
        </SaveBar>
      ) : null}
    </>
  );
}

function FoundLine({ row: r, venue, problem, ticked, onTick }: { row: Found; venue?: string; problem?: string; ticked: boolean; onTick?: (on: boolean) => void }) {
  const said = [r.primaryType ? named(r.primaryType.replace(/_/g, " ")) : null, r.rating ? `★ ${r.rating} (${(r.ratingCount ?? 0).toLocaleString("en-GB")})` : null].filter(Boolean).join(" · ");
  const body = (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{r.name}</span>
        <span className="text-[13px] text-mutedbrown">{said}</span>
      </div>
      <div className="mt-0.5 text-[13px] text-mutedbrown">{r.address}</div>
      {r.already || (!r.branch && (r.areaKnown || !r.area)) ? null : (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {r.branch ? <span className="badge b-off">We have the one in {r.branch}</span> : null}
          {r.area && !r.areaKnown ? <span className="badge b-off">New area: {r.area}</span> : null}
        </div>
      )}
      {problem ? <div className="mt-1 text-[13px] font-semibold text-staletext">{problem}</div> : null}
    </div>
  );
  if (venue)
    return (
      <div className="adm-line adm-dim flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-3">
        {body}
        <span className="text-[13.5px]">
          <b className="font-semibold">Added.</b>{" "}
          <AdminLink href={`/admin/menu/${venue}`} className="font-semibold text-flame">
            Add its menu
          </AdminLink>
        </span>
      </div>
    );
  return onTick ? (
    <label className="adm-line flex cursor-pointer items-start gap-3 px-3.5 py-3">
      <input type="checkbox" className="mt-0.5 h-[17px] w-[17px] shrink-0" checked={ticked} onChange={(e) => onTick(e.target.checked)} />
      {body}
    </label>
  ) : (
    <div className="adm-line px-3.5 py-3">{body}</div>
  );
}
