"use client";

import { fold } from "@/lib/fold";
import { TRAVEL_MODES, tripFareText, type IntercityRoute, type TravelMode } from "@/lib/trips";
import { CheckedOn, Field, Tick } from "./Field";
import { Records, postTo } from "./Records";
import { dateLabel } from "./dates";

const API = "/api/admin/trips";
const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const txt = (s: string) => s.trim() || null;
const str = (x: unknown) => (x == null ? "" : String(x));
const modeLabel = (m: string) => TRAVEL_MODES.find((x) => x.id === m)?.label ?? m;
const between = (r: IntercityRoute) => `${r.from_town} ${r.both_ways ? "↔" : "→"} ${r.to_town}`;
const noFare = (r: IntercityRoute) => r.fare_min_ghs == null && r.fare_max_ghs == null;

/** A form's boxes hold text; the row is made from it on saving. */
const draftOf = (r: IntercityRoute | null) => ({
  from_town: r?.from_town ?? "Accra",
  to_town: str(r?.to_town),
  mode: (r?.mode ?? "bus") as TravelMode,
  operator: str(r?.operator),
  service: str(r?.service),
  both_ways: r?.both_ways ?? true,
  from_station: str(r?.from_station),
  to_station: str(r?.to_station),
  departures: str(r?.departures),
  duration_mins: str(r?.duration_mins),
  fare_min: str(r?.fare_min_ghs),
  fare_max: str(r?.fare_max_ghs),
  book_url: str(r?.book_url),
  book_phone: str(r?.book_phone),
  source_url: str(r?.source_url),
  notes: str(r?.notes),
  checked_on: str(r?.checked_on),
  is_active: r?.is_active ?? true,
});
type Draft = ReturnType<typeof draftOf>;

async function save(d: Draft, r: IntercityRoute | null): Promise<string | null> {
  const { is_active, fare_min, fare_max, ...rest } = d;
  const row = {
    ...rest,
    from_town: d.from_town.trim(),
    to_town: d.to_town.trim(),
    operator: d.operator.trim(),
    service: d.service.trim(),
    from_station: txt(d.from_station),
    to_station: txt(d.to_station),
    departures: txt(d.departures),
    duration_mins: num(d.duration_mins),
    fare_min_ghs: num(fare_min),
    fare_max_ghs: num(fare_max),
    book_url: txt(d.book_url),
    book_phone: txt(d.book_phone),
    source_url: txt(d.source_url),
    notes: txt(d.notes),
    checked_on: txt(d.checked_on),
  };
  const failed = await postTo(API, { action: "route", id: r?.id ?? null, ...row });
  // Hidden or shown is its own switch, and only sent when it was pressed.
  if (failed || !r || is_active === r.is_active) return failed;
  return postTo(API, { action: "route_active", id: r.id, is_active });
}

/**
 * Every way between two towns (0101): a line is one company's service. A
 * fare goes in only as somebody read it or was told it, with the day and
 * where from. One nobody knows is left empty, and the app says so.
 */
export function IntercityRoutes({ routes, towns, town }: { routes: IntercityRoute[]; towns: string[]; town: string }) {
  const operators = [...new Set(routes.map((r) => r.operator))].sort();
  return (
    <>
      <datalist id="trip-towns">
        {towns.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <datalist id="trip-operators">
        {operators.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <Records<IntercityRoute, Draft>
        rows={routes}
        id={(r) => r.id}
        unit={["way there", "ways there"]}
        placeholder="Town or company"
        start={town}
        match={(r, needle) => fold(`${r.from_town} ${r.to_town} ${r.operator} ${r.service}`).includes(needle)}
        filters={[
          { id: "all", label: "All", test: () => true },
          ...TRAVEL_MODES.map((m) => ({ id: m.id, label: m.id === "car" ? "Car" : m.label, test: (r: IntercityRoute) => r.mode === m.id })),
          { id: "fare", label: "No fare", test: noFare },
          { id: "hidden", label: "Hidden", test: (r) => !r.is_active },
        ]}
        add="Add a way there"
        empty="No ways there yet."
        columns={[
          { label: "Between", cell: between },
          { label: "How", cell: (r) => modeLabel(r.mode) },
          { label: "With", cell: (r) => `${r.operator}${r.service ? ` · ${r.service}` : ""}` },
          { label: "Fare", className: "whitespace-nowrap tabular-nums", cell: (r) => tripFareText(r.fare_min_ghs, r.fare_max_ghs) },
          { label: "Checked", className: "whitespace-nowrap", cell: (r) => (r.checked_on ? dateLabel(r.checked_on) : null) },
        ]}
        under={(r) => [modeLabel(r.mode), `${r.operator}${r.service ? ` ${r.service}` : ""}`, tripFareText(r.fare_min_ghs, r.fare_max_ghs)].filter(Boolean).join(" · ")}
        tags={(r) => (
          <>
            {r.is_active ? null : <span className="badge b-off">Hidden</span>}
            {noFare(r) ? <span className="badge b-stale">No fare</span> : null}
          </>
        )}
        dim={(r) => !r.is_active}
        title={between}
        note={(r) => `${r.operator}${r.service ? ` ${r.service}` : ""}`}
        draft={draftOf}
        problem={(d) =>
          d.from_town.trim().length < 2 || d.to_town.trim().length < 2
            ? "Say which towns it runs between first."
            : d.operator.trim().length < 2
              ? "Say who runs it first."
              : num(d.fare_min) != null && num(d.fare_max) != null && num(d.fare_min)! > num(d.fare_max)!
                ? "The lowest fare is more than the highest."
                : d.duration_mins.trim() && !(Number(d.duration_mins) >= 5 && Number(d.duration_mins) <= 1800)
                  ? "How long it takes is in minutes: 270 for four and a half hours."
                  : null
        }
        save={save}
        remove={{ ask: (r) => `Delete ${r.operator} ${r.from_town} to ${r.to_town}? This can't be undone. Hiding it keeps it here.`, run: (r) => postTo(API, { action: "route_delete", id: r.id }) }}
        form={(d, set, r) => (
          <>
            <Field label="From">
              <input className="inp" list="trip-towns" value={d.from_town} onChange={(e) => set({ from_town: e.target.value })} />
            </Field>
            <Field label="To">
              <input className="inp" list="trip-towns" placeholder="Hohoe" value={d.to_town} onChange={(e) => set({ to_town: e.target.value })} />
            </Field>
            <Field label="How">
              <select value={d.mode} onChange={(e) => set({ mode: e.target.value as TravelMode })}>
                {TRAVEL_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Company">
              <input className="inp" list="trip-operators" placeholder="VIP Jeoun" value={d.operator} onChange={(e) => set({ operator: e.target.value })} />
            </Field>
            <Field label="Class" help="Executive or standard, say. Leave it empty if there is only one kind.">
              <input className="inp" placeholder="Executive" value={d.service} onChange={(e) => set({ service: e.target.value })} />
            </Field>
            <Field label="Journey, minutes">
              <input className="inp" inputMode="numeric" placeholder="270" value={d.duration_mins} onChange={(e) => set({ duration_mins: e.target.value })} />
            </Field>
            <Field label="Lowest fare, GHS" help="Leave both empty when nobody knows it. For “from GHS 999”, fill in only this one.">
              <input className="inp" inputMode="decimal" placeholder="Not known" value={d.fare_min} onChange={(e) => set({ fare_min: e.target.value })} />
            </Field>
            <Field label="Highest fare, GHS">
              <input className="inp" inputMode="decimal" placeholder="The same if it is fixed" value={d.fare_max} onChange={(e) => set({ fare_max: e.target.value })} />
            </Field>
            <CheckedOn label="Fare checked on" value={d.checked_on} onChange={(checked_on) => set({ checked_on })} />
            <Field label="Where the fare is from">
              <input className="inp" placeholder="https://" value={d.source_url} onChange={(e) => set({ source_url: e.target.value })} />
            </Field>
            <Field label="Leaves from">
              <input className="inp" placeholder="VIP station, Circle" value={d.from_station} onChange={(e) => set({ from_station: e.target.value })} />
            </Field>
            <Field label="Arrives at">
              <input className="inp" placeholder="Asafo, Kumasi" value={d.to_station} onChange={(e) => set({ to_station: e.target.value })} />
            </Field>
            <Field label="When it leaves" wide>
              <input className="inp" placeholder="6am, 9am, 1pm, or when full" value={d.departures} onChange={(e) => set({ departures: e.target.value })} />
            </Field>
            <Field label="Book online">
              <input className="inp" type="url" placeholder="https://" value={d.book_url} onChange={(e) => set({ book_url: e.target.value })} />
            </Field>
            <Field label="Book by phone">
              <input className="inp" inputMode="tel" placeholder="030" value={d.book_phone} onChange={(e) => set({ book_phone: e.target.value })} />
            </Field>
            <Field label="Anything else" wide>
              <input className="inp" placeholder="Book a day ahead in December" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
            <div className="md:col-span-2">
              <Tick checked={d.both_ways} onChange={(both_ways) => set({ both_ways })}>
                Runs back too, at the same fare
              </Tick>
              {r ? (
                <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
                  Shown in the app
                </Tick>
              ) : null}
            </div>
          </>
        )}
      />
    </>
  );
}
