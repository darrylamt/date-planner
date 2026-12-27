"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fold } from "@/lib/fold";
import { haversineKm } from "@/lib/transport";
import { AdminLink } from "./AdminLink";
import { Field } from "./Field";
import { FindBox } from "./FindBox";
import { Records, postTo } from "./Records";

type At = [number, number];

export interface AreaPlace {
  id: string;
  name: string;
  type: string;
  /** Can go in plans, waits for a price, is switched off, or is somewhere to stay. */
  state: "ready" | "price" | "off" | "stay";
  at: At | null;
}

export interface AreaRow {
  id: string;
  name: string;
  town: string;
  places: AreaPlace[];
  /** How many of them can go in plans. */
  usable: number;
  at: At | null;
  /** Kilometres from its town, when that is too many. */
  far: number | null;
  /** In the app's own list. Null when the app didn't answer. */
  offered: boolean | null;
}

const placesWord = (n: number) => (n === 1 ? "1 place" : `${n} places`);
const kmBetween = (a: At, b: At) => haversineKm({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] });

/** Why the app leaves it out, or what is odd about it. */
function noteOf(a: AreaRow) {
  if (a.far) return a.offered ? `The app offers it as part of ${a.town}, ${a.far} km away.` : `${a.far} km from ${a.town}.`;
  if (a.offered !== false || !a.places.length) return undefined;
  return a.usable ? `Not in the app: no plan can be made in ${a.town} yet.` : "Not in the app: none of its places can go in plans yet.";
}

export function AreasManager({ rows }: { rows: AreaRow[] }) {
  const towns = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of rows) n.set(r.town, (n.get(r.town) ?? 0) + r.places.length);
    return [...n].sort((a, b) => b[1] - a[1]).map(([town]) => town);
  }, [rows]);

  return (
    <Records<AreaRow, { name: string; town: string }>
      rows={rows}
      id={(a) => a.id}
      unit={["area", "areas"]}
      placeholder="Area or town"
      match={(a, needle) => fold(`${a.name} ${a.town}`).includes(needle)}
      filters={[
        { id: "all", label: "All", test: () => true },
        { id: "app", label: "In the app", test: (a) => a.offered === true },
        { id: "not", label: "Not in the app", test: (a) => a.offered === false && a.places.length > 0 },
        { id: "far", label: "Far from its town", test: (a) => a.far !== null },
        { id: "empty", label: "No places yet", test: (a) => !a.places.length },
      ]}
      add="Add an area"
      columns={[
        { label: "Area", cell: (a) => a.name },
        { label: "Town", cell: (a) => a.town },
        { label: "Places", cell: (a) => a.places.length || null, className: "tabular-nums" },
        { label: "Can go in plans", cell: (a) => a.usable || null, className: "tabular-nums" },
      ]}
      under={(a) => `${a.town} · ${a.places.length ? `${placesWord(a.places.length)}, ${a.usable || "none"} for plans` : "no places yet"}`}
      tags={(a) => (
        <>
          {a.far ? <span className="badge b-stale">{a.far} km from {a.town}</span> : null}
          {a.offered === false && a.places.length ? <span className="badge b-off">Not in the app</span> : null}
        </>
      )}
      empty="No areas here."
      title={(a) => a.name}
      note={noteOf}
      draft={(a) => ({ name: a?.name ?? "", town: a?.town ?? "Accra" })}
      form={(d, set, a) => (
        <>
          <Field label="Name">
            <input className="inp" value={d.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Town">
            <TownBox value={d.town} towns={towns} onChange={(town) => set({ town })} />
          </Field>
          {a?.places.length ? <PlacesIn area={a} areas={rows} /> : null}
        </>
      )}
      problem={(d) => (!d.name.trim() ? "Type its name." : !d.town.trim() ? "Choose its town." : null)}
      save={(d, a) => postTo("/api/admin/areas", { action: "save", id: a?.id, name: d.name, town: d.town })}
      remove={{
        // One with places in it goes once they have been moved.
        can: (a) => !a.places.length,
        ask: (a) => `Delete ${a.name}?`,
        run: (a) => postTo("/api/admin/areas", { action: "delete", id: a.id }),
      }}
    />
  );
}

/** The towns there are, and a way to type another. */
function TownBox({ value, towns, onChange }: { value: string; towns: string[]; onChange: (town: string) => void }) {
  const [typing, setTyping] = useState(false);
  if (typing) return <input className="inp" aria-label="Town" placeholder="Type the town" autoFocus value={value} onChange={(e) => onChange(e.target.value)} />;
  return (
    <select
      className="inp"
      aria-label="Town"
      value={value}
      onChange={(e) => {
        const another = e.target.value === "+";
        if (another) setTyping(true);
        onChange(another ? "" : e.target.value);
      }}
    >
      {towns.map((t) => (
        <option key={t}>{t}</option>
      ))}
      <option value="+">Another town…</option>
    </select>
  );
}

const STATE = { ready: null, price: "No price", off: "Switched off", stay: null } as const;

/** What is filed there, each with a way to the area it is really in. */
function PlacesIn({ area, areas }: { area: AreaRow; areas: AreaRow[] }) {
  const router = useRouter();
  const [moving, setMoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function move(p: AreaPlace, to: AreaRow) {
    setMoving(null);
    setError(await postTo("/api/admin/venues/area", { venueId: p.id, areaId: to.id }));
    router.refresh();
  }

  return (
    <div className="min-w-0 md:col-span-2">
      <div className="flbl">{placesWord(area.places.length)}</div>
      {error ? (
        <p role="alert" className="mb-2 text-[13px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
      <ul className="divide-y divide-[color:var(--a-line)]">
        {area.places.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <div className="min-w-0 flex-1 text-[14px]">
              <AdminLink href={`/admin/${p.type === "stay" ? "stays" : "venues"}/${p.id}`} className="font-semibold hover:underline">
                {p.name}
              </AdminLink>
              <div className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-mutedbrown">
                {p.type[0].toUpperCase() + p.type.slice(1)}
                {STATE[p.state] ? <span className={`badge ${p.state === "off" ? "b-off" : "b-stale"}`}>{STATE[p.state]}</span> : null}
              </div>
            </div>
            {moving === p.id ? (
              <div className="w-full sm:w-[250px]">
                <MoveBox place={p} areas={areas.filter((a) => a.id !== area.id)} onPick={(to) => void move(p, to)} onLeave={() => setMoving(null)} />
              </div>
            ) : (
              <button type="button" className="btn2 btnsm" aria-label={`Move ${p.name}`} onClick={() => setMoving(p.id)}>
                Move
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The nearest areas to a place's pin first, and any other by typing. */
function MoveBox({ place, areas, onPick, onLeave }: { place: AreaPlace; areas: AreaRow[]; onPick: (a: AreaRow) => void; onLeave: () => void }) {
  const near = useMemo(() => {
    const { at } = place;
    const far = (a: AreaRow) => (at && a.at ? kmBetween(at, a.at) : Infinity);
    return areas.map((a) => ({ a, km: far(a) })).sort((x, y) => (x.km === y.km ? x.a.name.localeCompare(y.a.name) : x.km - y.km));
  }, [place, areas]);
  return (
    <FindBox
      rows={near}
      match={({ a }, typed) => fold(`${a.name} ${a.town}`).includes(fold(typed))}
      line={({ a, km }) => ({ key: a.id, name: a.name, more: Number.isFinite(km) ? `${a.town} · ${km < 10 ? km.toFixed(1) : Math.round(km)} km away` : a.town })}
      onPick={({ a }) => onPick(a)}
      onLeave={onLeave}
      label={`Move ${place.name} to`}
      placeholder="Type the area"
      none="No area has that name."
      start
    />
  );
}
