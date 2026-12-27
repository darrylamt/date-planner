"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fold } from "@/lib/fold";
import { fareText } from "@/lib/transit";
import { CheckedOn, Field } from "./Field";
import { Seg } from "./Pills";
import { Records } from "./Records";
import { FareBoxes, faresCrossed, num, txt } from "./TrotroFares";
import { dateLabel, todayIso } from "./dates";

type Status = "unchecked" | "confirmed" | "hidden";

/** One direction of a mapped route. */
export interface MapLine {
  id: string;
  /** Both directions of a route share it. */
  route: string;
  name: string;
  headsign: string | null;
  every: number | null;
  status: Status;
  called_as: string | null;
  fare_min_ghs: number | null;
  fare_max_ghs: number | null;
  notes: string | null;
  checked_on: string | null;
  stops: number;
  /** Our places within 500 m of one of its stops. */
  near: number;
}

interface MapRoute {
  id: string;
  name: string;
  near: number;
  ways: MapLine[];
}

const wayOf = (l: MapLine) => ({
  id: l.id,
  status: l.status,
  called_as: l.called_as ?? "",
  fare_min: l.fare_min_ghs == null ? "" : String(l.fare_min_ghs),
  fare_max: l.fare_max_ghs == null ? "" : String(l.fare_max_ghs),
  notes: l.notes ?? "",
  checked_on: l.checked_on ?? "",
});
type Way = ReturnType<typeof wayOf>;
/** `landmarks`: only the ones typed in just now, by stop. */
type Draft = { ways: Way[]; landmarks: Record<string, string> };

/** What all its directions say, or the least sure of them. */
const stateOf = (r: MapRoute): Status => (r.ways.every((w) => w.status === "hidden") ? "hidden" : r.ways.some((w) => w.status === "unchecked") ? "unchecked" : "confirmed");
const fareOf = (r: MapRoute) => r.ways.map((w) => fareText(w.fare_min_ghs, w.fare_max_ghs)).find(Boolean) ?? null;
const lastChecked = (r: MapRoute) => r.ways.map((w) => w.checked_on ?? "").sort().at(-1) || null;

function byRoute(lines: MapLine[]): MapRoute[] {
  const routes = new Map<string, MapLine[]>();
  for (const l of lines) routes.set(l.route, [...(routes.get(l.route) ?? []), l]);
  return [...routes.entries()]
    .map(([id, ways]) => ({ id, name: ways[0].name, near: Math.max(...ways.map((w) => w.near)), ways }))
    .sort((a, b) => b.near - a.near || a.name.localeCompare(b.name));
}

async function save(d: Draft, r: MapRoute | null): Promise<string | null> {
  const db = createClient();
  const before = r ? r.ways.map(wayOf) : [];
  const ways = d.ways.filter((w, i) => JSON.stringify(w) !== JSON.stringify(before[i]));
  const done = await Promise.all([
    ...ways.map((w) =>
      db
        .from("trotro_lines")
        .update({ status: w.status, called_as: txt(w.called_as), fare_min_ghs: num(w.fare_min), fare_max_ghs: num(w.fare_max), notes: txt(w.notes), checked_on: txt(w.checked_on) })
        .eq("id", w.id)
    ),
    ...Object.entries(d.landmarks).map(([stop, landmark]) => db.from("trotro_stops").update({ landmark: txt(landmark) }).eq("id", stop)),
  ]);
  return done.find((x) => x.error)?.error?.message ?? null;
}

/**
 * The 2019 route map, checked a route at a time.
 *
 * The map is seven years old. Nothing on it is wrong because it is old, but
 * nothing on it is right because it was once, so every line starts as not
 * checked and people are told so. It counts as running once somebody has
 * ridden it or asked somebody who does. One that no longer runs is hidden
 * rather than deleted, so loading the map again can't bring it back. Those
 * passing the most of our places come first: that is where checking pays.
 */
export function TrotroMap({ lines }: { lines: MapLine[] }) {
  const routes = byRoute(lines);
  return (
    <Records<MapRoute, Draft>
      rows={routes}
      name="map"
      id={(r) => r.id}
      unit={["route", "routes"]}
      placeholder="Route or place"
      match={(r, needle) => fold(r.name).includes(needle) || r.ways.some((w) => fold(w.headsign ?? "").includes(needle))}
      filters={[
        { id: "all", label: "All", test: () => true },
        { id: "unchecked", label: "Not checked", test: (r) => stateOf(r) === "unchecked" },
        { id: "confirmed", label: "Runs", test: (r) => stateOf(r) === "confirmed" },
        { id: "hidden", label: "No longer runs", test: (r) => stateOf(r) === "hidden" },
      ]}
      empty="None."
      columns={[
        { label: "Route", cell: (r) => r.name },
        { label: "Our places near it", className: "tabular-nums", cell: (r) => r.near },
        { label: "Stops", className: "tabular-nums", cell: (r) => Math.max(...r.ways.map((w) => w.stops)) },
        { label: "Fare", className: "whitespace-nowrap tabular-nums", cell: fareOf },
        {
          label: "Checked",
          className: "whitespace-nowrap",
          cell: (r) => {
            const on = lastChecked(r);
            return on ? dateLabel(on) : null;
          },
        },
      ]}
      under={(r) => [`${r.near} of our places near it`, fareOf(r), stateOf(r) === "unchecked" ? "not checked" : null].filter(Boolean).join(" · ")}
      tags={(r) => {
        const state = stateOf(r);
        // Nothing for the ones nobody has checked: that is nearly all of them, and the last column says so.
        return state === "confirmed" ? <span className="badge b-ok">Runs</span> : state === "hidden" ? <span className="badge b-off">No longer runs</span> : null;
      }}
      dim={(r) => stateOf(r) === "hidden"}
      title={(r) => r.name}
      note={(r) => {
        const every = r.ways.find((w) => w.every)?.every;
        return every ? `One about every ${every} minutes in 2019` : undefined;
      }}
      draft={(r) => ({ ways: (r?.ways ?? []).map(wayOf), landmarks: {} })}
      problem={(d) => (d.ways.some((w) => faresCrossed(w.fare_min, w.fare_max)) ? "The lowest fare is more than the highest." : null)}
      save={save}
      form={(d, set, r) =>
        d.ways.map((w, i) => {
          const change = (patch: Partial<Way>) => set({ ways: d.ways.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
          const line = r?.ways[i];
          return (
            <section key={w.id} className={`grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-2 ${i ? "border-t border-[var(--a-line)] pt-5" : ""}`}>
              <h3 className="text-[15px] font-semibold md:col-span-2">Towards {line?.headsign ?? "the other end"}</h3>
              <div className="md:col-span-2">
                <Seg
                  label={`Towards ${line?.headsign ?? "the other end"}`}
                  current={w.status}
                  options={[
                    { id: "unchecked", label: "Not checked" },
                    { id: "confirmed", label: "Runs" },
                    { id: "hidden", label: "No longer runs" },
                  ]}
                  onPick={(id) => change({ status: id as Status, checked_on: id === "unchecked" ? "" : w.checked_on || todayIso() })}
                />
              </div>
              {w.status === "hidden" ? null : (
                <>
                  <Field label="What the mate calls out">
                    <input className="inp" maxLength={120} placeholder="Madina! Madina!" value={w.called_as} onChange={(e) => change({ called_as: e.target.value })} />
                  </Field>
                  {w.status === "confirmed" ? <CheckedOn value={w.checked_on} onChange={(checked_on) => change({ checked_on })} help="The day somebody rode it, or asked somebody who does." /> : null}
                  <FareBoxes min={w.fare_min} max={w.fare_max} onChange={(fare_min, fare_max) => change({ fare_min, fare_max })} />
                  <Field label="Notes" wide>
                    <input className="inp" maxLength={400} placeholder="Loads at the new terminal now" value={w.notes} onChange={(e) => change({ notes: e.target.value })} />
                  </Field>
                </>
              )}
              <Stops line={w.id} count={line?.stops ?? 0} typed={d.landmarks} onType={(stop, landmark) => set({ landmarks: { ...d.landmarks, [stop]: landmark } })} />
            </section>
          );
        })
      }
    />
  );
}

interface Stop {
  seq: number;
  minutes: number | null;
  trotro_stops: { id: string; name: string; landmark: string | null; lat: number; lng: number } | null;
}

/**
 * Its stops in riding order, each with a name a newcomer can use. The map
 * calls thirty-eight of them "Junction": a landmark given here is what people
 * see instead, on every line that stops there.
 */
function Stops({ line, count, typed, onType }: { line: string; count: number; typed: Record<string, string>; onType: (stop: string, landmark: string) => void }) {
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function read() {
    if (stops) return;
    const { data, error } = await createClient().from("trotro_line_stops").select("seq, minutes, trotro_stops(id, name, landmark, lat, lng)").eq("line_id", line).order("seq");
    if (error) return setError(error.message);
    setStops((data ?? []) as unknown as Stop[]);
  }

  return (
    <details className="adm-fold !ml-0 md:col-span-2" onToggle={(e) => e.currentTarget.open && void read()}>
      <summary className="!-ml-2.5">{count === 1 ? "1 stop" : `${count} stops`}</summary>
      {error ? <p className="text-[13px] text-staletext">{error}</p> : null}
      {stops ? (
        <ol className="mt-1 grid gap-2">
          {stops.map(({ seq, minutes, trotro_stops: s }) =>
            s ? (
              <li key={seq} className="grid grid-cols-[22px_minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2 text-[13.5px]">
                <span className="tabular-nums text-mutedbrown">{seq}</span>
                <span className="min-w-0">
                  <a href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="font-semibold underline-offset-2 hover:underline">
                    {s.name}
                  </a>
                  {minutes == null ? null : <span className="text-mutedbrown"> {Math.round(minutes)} min</span>}
                </span>
                <input className="inp" maxLength={160} aria-label={`A landmark for ${s.name}`} placeholder="Landmark" value={typed[s.id] ?? s.landmark ?? ""} onChange={(e) => onType(s.id, e.target.value)} />
              </li>
            ) : null
          )}
        </ol>
      ) : error ? null : (
        <p className="text-[13px] text-mutedbrown">Reading its stops…</p>
      )}
    </details>
  );
}
