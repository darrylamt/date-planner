"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fold } from "@/lib/fold";
import { fareText, type CarRental, type TrotroRoute, type TrotroStation, type VenueAccess } from "@/lib/transit";
import { CheckedOn, Field, Tick } from "./Field";
import { PinField } from "./PinField";
import { Records } from "./Records";
import { FareBoxes, faresCrossed, num, txt } from "./TrotroFares";
import { dateLabel } from "./dates";

/**
 * The parts of Trotros somebody fills in by hand (0059): the stations, the
 * rides between them, how to reach each of our places, and who rents cars.
 * No public source has any of it, so every line is somebody's own trip and
 * says when it was last checked.
 */

const str = (x: unknown) => (x == null ? "" : String(x));
type Failed = { error: { message: string; code?: string } | null };
/** What went wrong with a write, if anything did. The tables let admins in themselves. */
const said = ({ error }: Failed, taken = "That one is already here.") => (error ? (error.code === "23505" ? taken : error.message) : null);
const checked = (on: string | null) => (on ? dateLabel(on) : null);

function Tags({ off, unchecked }: { off?: boolean; unchecked: boolean }) {
  return off ? <span className="badge b-off">Hidden</span> : unchecked ? <span className="badge b-stale">Not checked</span> : null;
}

/* ── stations ── */

/** The big loading stations everybody in Accra knows by name. Where to stand in each is for somebody who has been. */
const BIG_STATIONS = ["Circle", "37 Station", "Madina Station", "Kaneshie Station", "Tema Station", "Achimota Station", "Lapaz", "Tudu"];

const stationDraft = (s: TrotroStation | null) => ({
  name: str(s?.name),
  area_id: str(s?.area_id),
  lat: str(s?.lat),
  lng: str(s?.lng),
  where_exactly: str(s?.where_exactly),
  is_hub: s?.is_hub ?? false,
  is_active: s?.is_active ?? true,
  checked_on: str(s?.checked_on),
});

export function Stations({ stations, areas }: { stations: TrotroStation[]; areas: { id: string; name: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const have = new Set(stations.map((s) => fold(s.name)));
  const missing = BIG_STATIONS.filter((n) => !have.has(fold(n)));

  async function addBig() {
    setError(said(await createClient().from("trotro_stations").insert(missing.map((name) => ({ name, is_hub: true })))));
    router.refresh();
  }

  return (
    <>
      {error ? (
        <p className="mb-3 text-[14px] font-semibold text-staletext" role="alert">
          {error}
        </p>
      ) : null}
      <Records<TrotroStation, ReturnType<typeof stationDraft>>
        rows={stations}
        name="stations"
        id={(s) => s.id}
        unit={["station", "stations"]}
        placeholder="Station or area"
        match={(s, needle) => fold(`${s.name} ${areaName.get(s.area_id ?? "") ?? ""}`).includes(needle)}
        filters={[
          { id: "all", label: "All", test: () => true },
          { id: "pin", label: "No pin", test: (s) => s.lat == null },
          { id: "unchecked", label: "Not checked", test: (s) => !s.checked_on },
          { id: "hidden", label: "Hidden", test: (s) => !s.is_active },
        ]}
        end={
          missing.length ? (
            <button type="button" className="adm-quiet" title={missing.join(", ")} onClick={() => void addBig()}>
              Add the {missing.length} big stations
            </button>
          ) : null
        }
        add="Add a station"
        empty="No stations yet."
        columns={[
          { label: "Station", cell: (s) => s.name },
          { label: "Where to stand", cell: (s) => s.where_exactly },
          { label: "Area", cell: (s) => areaName.get(s.area_id ?? "") },
          { label: "Checked", className: "whitespace-nowrap", cell: (s) => checked(s.checked_on) },
        ]}
        under={(s) => s.where_exactly ?? areaName.get(s.area_id ?? "") ?? null}
        tags={(s) => (
          <>
            {s.lat == null ? <span className="badge b-stale">No pin</span> : null}
            <Tags off={!s.is_active} unchecked={!s.checked_on} />
          </>
        )}
        dim={(s) => !s.is_active}
        title={(s) => s.name}
        draft={stationDraft}
        problem={(d) => (d.name.trim().length < 2 ? "Give it a name first." : null)}
        save={async (d, s) => {
          const row = { ...d, name: d.name.trim(), area_id: d.area_id || null, lat: num(d.lat), lng: num(d.lng), where_exactly: txt(d.where_exactly), checked_on: txt(d.checked_on) };
          const db = createClient().from("trotro_stations");
          return said(s ? await db.update(row).eq("id", s.id) : await db.insert(row), "There is already a station with that name.");
        }}
        remove={{ ask: (s) => `Delete ${s.name}? The rides to and from it go too. This can't be undone.`, run: async (s) => said(await createClient().from("trotro_stations").delete().eq("id", s.id)) }}
        form={(d, set, s) => (
          <>
            <Field label="Name">
              <input className="inp" maxLength={80} placeholder="Circle" value={d.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Area">
              <select value={d.area_id} onChange={(e) => set({ area_id: e.target.value })}>
                <option value="">None</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Where exactly to stand" wide>
              <textarea className="ta min-h-[72px]" maxLength={400} placeholder="The Nkrumah Circle side, under the overpass, by the Total" value={d.where_exactly} onChange={(e) => set({ where_exactly: e.target.value })} />
            </Field>
            <PinField lat={d.lat} lng={d.lng} onPlace={(p) => set({ lat: str(p.lat), lng: str(p.lng) })} />
            <CheckedOn value={d.checked_on} onChange={(checked_on) => set({ checked_on })} help="The day somebody was there, or asked somebody who uses it." />
            <div className="md:col-span-2">
              <Tick checked={d.is_hub} onChange={(is_hub) => set({ is_hub })}>
                A big one, where people change
              </Tick>
              {s ? (
                <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
                  Shown to people
                </Tick>
              ) : null}
            </div>
          </>
        )}
      />
    </>
  );
}

/* ── rides ── */

const rideDraft = (r: TrotroRoute | null) => ({
  from: str(r?.from_station_id),
  to: str(r?.to_station_id),
  called_as: str(r?.called_as),
  board_note: str(r?.board_note),
  fare_min: str(r?.fare_min_ghs),
  fare_max: str(r?.fare_max_ghs),
  minutes: str(r?.minutes),
  runs: str(r?.runs),
  notes: str(r?.notes),
  checked_on: str(r?.checked_on),
  is_active: r?.is_active ?? true,
  back: false,
});

/** One line is one direct ride, one way, as somebody took it. */
export function Rides({ stations, rides }: { stations: TrotroStation[]; rides: TrotroRoute[] }) {
  const name = new Map(stations.map((s) => [s.id, s.name]));
  const between = (r: TrotroRoute) => `${name.get(r.from_station_id) ?? "?"} → ${name.get(r.to_station_id) ?? "?"}`;
  const choices = (
    <>
      <option value="">Choose one</option>
      {stations.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </>
  );
  return (
    <Records<TrotroRoute, ReturnType<typeof rideDraft>>
      rows={rides}
      name="rides"
      id={(r) => r.id}
      unit={["ride", "rides"]}
      placeholder="Station"
      match={(r, needle) => fold(between(r)).includes(needle)}
      filters={[
        { id: "all", label: "All", test: () => true },
        { id: "fare", label: "No fare", test: (r) => r.fare_min_ghs == null && r.fare_max_ghs == null },
        { id: "unchecked", label: "Not checked", test: (r) => !r.checked_on },
        { id: "hidden", label: "Hidden", test: (r) => !r.is_active },
      ]}
      add={stations.length > 1 ? "Add a ride" : undefined}
      empty={stations.length > 1 ? "No rides yet." : "A ride goes between two stations. Add those first."}
      columns={[
        { label: "Ride", cell: between },
        { label: "Called out", cell: (r) => r.called_as },
        { label: "Fare", className: "whitespace-nowrap tabular-nums", cell: (r) => fareText(r.fare_min_ghs, r.fare_max_ghs) },
        { label: "Takes", className: "whitespace-nowrap tabular-nums", cell: (r) => (r.minutes ? `${r.minutes} min` : null) },
        { label: "Checked", className: "whitespace-nowrap", cell: (r) => checked(r.checked_on) },
      ]}
      under={(r) => [fareText(r.fare_min_ghs, r.fare_max_ghs), r.minutes ? `${r.minutes} min` : null].filter(Boolean).join(" · ")}
      tags={(r) => <Tags off={!r.is_active} unchecked={!r.checked_on} />}
      dim={(r) => !r.is_active}
      title={between}
      draft={rideDraft}
      problem={(d) =>
        !d.from || !d.to
          ? "Choose both stations first."
          : d.from === d.to
            ? "Those are the same station."
            : faresCrossed(d.fare_min, d.fare_max)
              ? "The lowest fare is more than the highest."
              : null
      }
      save={async (d, r) => {
        const row = {
          from_station_id: d.from,
          to_station_id: d.to,
          called_as: txt(d.called_as),
          board_note: txt(d.board_note),
          fare_min_ghs: num(d.fare_min),
          fare_max_ghs: num(d.fare_max),
          minutes: num(d.minutes),
          runs: txt(d.runs),
          notes: txt(d.notes),
          checked_on: txt(d.checked_on),
          is_active: d.is_active,
        };
        const db = createClient().from("trotro_routes");
        if (r) return said(await db.update(row).eq("id", r.id));
        // The way back is a ride of its own, and only when somebody took it: trotros don't always run
        // the same road home. Where it loads is left out, because the other end loads somewhere else.
        return said(await db.insert(d.back ? [row, { ...row, board_note: null, from_station_id: d.to, to_station_id: d.from }] : [row]));
      }}
      remove={{ ask: (r) => `Delete ${between(r)}? This can't be undone.`, run: async (r) => said(await createClient().from("trotro_routes").delete().eq("id", r.id)) }}
      form={(d, set, r) => (
        <>
          <Field label="From">
            <select value={d.from} onChange={(e) => set({ from: e.target.value })}>
              {choices}
            </select>
          </Field>
          <Field label="To">
            <select value={d.to} onChange={(e) => set({ to: e.target.value })}>
              {choices}
            </select>
          </Field>
          <Field label="What the mate calls out">
            <input className="inp" maxLength={120} placeholder="Madina! Madina!" value={d.called_as} onChange={(e) => set({ called_as: e.target.value })} />
          </Field>
          <Field label="Where it loads in the station">
            <input className="inp" maxLength={300} placeholder="Front row, by the footbridge" value={d.board_note} onChange={(e) => set({ board_note: e.target.value })} />
          </Field>
          <FareBoxes min={d.fare_min} max={d.fare_max} onChange={(fare_min, fare_max) => set({ fare_min, fare_max })} />
          <Field label="Takes, minutes">
            <input className="inp" inputMode="numeric" placeholder="40" value={d.minutes} onChange={(e) => set({ minutes: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
          </Field>
          <Field label="When it runs">
            <input className="inp" maxLength={160} placeholder="5am to 10pm, every few minutes" value={d.runs} onChange={(e) => set({ runs: e.target.value })} />
          </Field>
          <Field label="Anything else">
            <input className="inp" maxLength={400} placeholder="Twice as long after 4pm" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <CheckedOn value={d.checked_on} onChange={(checked_on) => set({ checked_on })} help="The day somebody rode it, or asked somebody who does." />
          <div className="md:col-span-2">
            {r ? (
              <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
                Shown to people
              </Tick>
            ) : (
              <Tick checked={d.back} onChange={(back) => set({ back })}>
                The way back too: I have ridden it
              </Tick>
            )}
          </div>
        </>
      )}
    />
  );
}

/* ── directions to our places ── */

export interface AccessLine {
  id: string;
  name: string;
  area: string;
  pin: boolean;
  access: VenueAccess | null;
}

const accessDraft = (v: AccessLine | null) => ({
  landmark: str(v?.access?.landmark),
  station_id: str(v?.access?.station_id),
  drop_point: str(v?.access?.drop_point),
  walk_minutes: str(v?.access?.walk_minutes),
  walk_directions: str(v?.access?.walk_directions),
  checked_on: str(v?.access?.checked_on),
});

export function Directions({ venues, stations }: { venues: AccessLine[]; stations: { id: string; name: string }[] }) {
  const station = new Map(stations.map((s) => [s.id, s.name]));
  return (
    <Records<AccessLine, ReturnType<typeof accessDraft>>
      rows={venues}
      name="directions"
      id={(v) => v.id}
      unit={["place", "places"]}
      placeholder="Place or area"
      match={(v, needle) => fold(`${v.name} ${v.area}`).includes(needle)}
      filters={[
        { id: "all", label: "All", test: () => true },
        { id: "done", label: "With directions", test: (v) => Boolean(v.access?.landmark || v.access?.station_id) },
        { id: "none", label: "None yet", test: (v) => !v.access?.landmark && !v.access?.station_id },
      ]}
      empty="None."
      columns={[
        { label: "Place", cell: (v) => v.name },
        { label: "Area", cell: (v) => v.area },
        { label: "Tell the driver", cell: (v) => v.access?.landmark },
        { label: "Get off at", cell: (v) => station.get(v.access?.station_id ?? "") },
        { label: "Checked", className: "whitespace-nowrap", cell: (v) => checked(v.access?.checked_on ?? null) },
      ]}
      under={(v) => [v.area, v.access?.landmark].filter(Boolean).join(" · ")}
      title={(v) => v.name}
      note={(v) => (
        <>
          {v.area}{" "}
          <a href={`/getting-there?venue=${v.id}`} target="_blank" rel="noreferrer" className="font-semibold text-flame">
            See how it looks
          </a>
        </>
      )}
      draft={accessDraft}
      problem={(d) => (Number(d.walk_minutes) > 90 ? "That is more than 90 minutes on foot." : null)}
      save={async (d, v) =>
        said(
          await createClient()
            .from("venue_access")
            .upsert({
              venue_id: v!.id,
              landmark: txt(d.landmark),
              station_id: d.station_id || null,
              drop_point: txt(d.drop_point),
              walk_minutes: num(d.walk_minutes),
              walk_directions: txt(d.walk_directions),
              checked_on: txt(d.checked_on),
              updated_at: new Date().toISOString(),
            })
        )
      }
      form={(d, set, v) => (
        <>
          <Field label="What to tell a driver" wide help={`A landmark a driver knows, not a street number.${v?.pin ? "" : " This place has no pin on the map, so nothing else says where it is."}`}>
            <input className="inp" maxLength={200} placeholder="Oxford Street, opposite Koala" value={d.landmark} onChange={(e) => set({ landmark: e.target.value })} />
          </Field>
          <Field label="By trotro, get off at" help={stations.length ? undefined : "Add its station first, under Stations."}>
            <select value={d.station_id} onChange={(e) => set({ station_id: e.target.value })}>
              <option value="">Not by trotro</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="What to say to the mate">
            <input className="inp" maxLength={200} placeholder="“Bus stop” at Danquah Circle" value={d.drop_point} onChange={(e) => set({ drop_point: e.target.value })} />
          </Field>
          <Field label="Then on foot, minutes">
            <input className="inp" inputMode="numeric" placeholder="6" value={d.walk_minutes} onChange={(e) => set({ walk_minutes: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
          </Field>
          <CheckedOn value={d.checked_on} onChange={(checked_on) => set({ checked_on })} help="The day somebody went this way." />
          <Field label="The walk" wide>
            <textarea className="ta min-h-[72px]" maxLength={400} placeholder="Cross at the lights, second left, above the pharmacy" value={d.walk_directions} onChange={(e) => set({ walk_directions: e.target.value })} />
          </Field>
        </>
      )}
    />
  );
}

/* ── car rentals ── */

const rentalDraft = (r: CarRental | null) => ({
  name: str(r?.name),
  phone: str(r?.phone),
  whatsapp_phone: str(r?.whatsapp_phone),
  website: str(r?.website),
  with_driver: r?.with_driver ?? true,
  self_drive: r?.self_drive ?? false,
  day_min: str(r?.day_rate_min_ghs),
  day_max: str(r?.day_rate_max_ghs),
  areas_served: str(r?.areas_served),
  notes: str(r?.notes),
  checked_on: str(r?.checked_on),
  is_active: r?.is_active ?? true,
});

const kinds = (r: CarRental) => [r.with_driver && "With a driver", r.self_drive && "Drive yourself"].filter(Boolean).join(", ") || null;

export function Rentals({ rentals }: { rentals: CarRental[] }) {
  return (
    <Records<CarRental, ReturnType<typeof rentalDraft>>
      rows={rentals}
      name="rentals"
      id={(r) => r.id}
      unit={["company", "companies"]}
      placeholder="Company"
      match={(r, needle) => fold(`${r.name} ${r.areas_served ?? ""}`).includes(needle)}
      filters={[
        { id: "all", label: "All", test: () => true },
        { id: "price", label: "No price", test: (r) => r.day_rate_min_ghs == null && r.day_rate_max_ghs == null },
        { id: "unchecked", label: "Not checked", test: (r) => !r.checked_on },
        { id: "hidden", label: "Hidden", test: (r) => !r.is_active },
      ]}
      add="Add a company"
      empty="No car rentals yet."
      columns={[
        { label: "Company", cell: (r) => r.name },
        { label: "Cars", cell: kinds },
        { label: "A day", className: "whitespace-nowrap tabular-nums", cell: (r) => fareText(r.day_rate_min_ghs, r.day_rate_max_ghs) },
        { label: "Phone", className: "whitespace-nowrap", cell: (r) => r.phone ?? r.whatsapp_phone },
        { label: "Checked", className: "whitespace-nowrap", cell: (r) => checked(r.checked_on) },
      ]}
      under={(r) => [kinds(r), fareText(r.day_rate_min_ghs, r.day_rate_max_ghs)].filter(Boolean).join(" · ")}
      tags={(r) => <Tags off={!r.is_active} unchecked={!r.checked_on} />}
      dim={(r) => !r.is_active}
      title={(r) => r.name}
      draft={rentalDraft}
      problem={(d) => (d.name.trim().length < 2 ? "Give the company's name first." : faresCrossed(d.day_min, d.day_max) ? "The lowest price is more than the highest." : null)}
      save={async (d, r) => {
        const row = {
          name: d.name.trim(),
          phone: txt(d.phone),
          whatsapp_phone: txt(d.whatsapp_phone),
          website: txt(d.website),
          with_driver: d.with_driver,
          self_drive: d.self_drive,
          day_rate_min_ghs: num(d.day_min),
          day_rate_max_ghs: num(d.day_max),
          areas_served: txt(d.areas_served),
          notes: txt(d.notes),
          checked_on: txt(d.checked_on),
          is_active: d.is_active,
        };
        const db = createClient().from("car_rentals");
        return said(r ? await db.update(row).eq("id", r.id) : await db.insert(row));
      }}
      remove={{ ask: (r) => `Delete ${r.name}? This can't be undone.`, run: async (r) => said(await createClient().from("car_rentals").delete().eq("id", r.id)) }}
      form={(d, set, r) => (
        <>
          <Field label="Company">
            <input className="inp" maxLength={120} value={d.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Website">
            <input className="inp" type="url" placeholder="https://" value={d.website} onChange={(e) => set({ website: e.target.value })} />
          </Field>
          <Field label="Phone">
            <input className="inp" inputMode="tel" placeholder="+233" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label="WhatsApp">
            <input className="inp" inputMode="tel" placeholder="+233" value={d.whatsapp_phone} onChange={(e) => set({ whatsapp_phone: e.target.value })} />
          </Field>
          <Field label="Lowest price a day, GHS">
            <input className="inp" inputMode="decimal" placeholder="Not known" value={d.day_min} onChange={(e) => set({ day_min: e.target.value })} />
          </Field>
          <Field label="Highest price a day, GHS">
            <input className="inp" inputMode="decimal" placeholder="The same if it is fixed" value={d.day_max} onChange={(e) => set({ day_max: e.target.value })} />
          </Field>
          <Field label="Where they go">
            <input className="inp" maxLength={200} placeholder="Accra and Tema, Kumasi if you ask" value={d.areas_served} onChange={(e) => set({ areas_served: e.target.value })} />
          </Field>
          <CheckedOn value={d.checked_on} onChange={(checked_on) => set({ checked_on })} help="The day they gave you these prices." />
          <Field label="Notes" wide>
            <input className="inp" maxLength={400} placeholder="Fuel included? A deposit? Airport pickup?" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <div className="md:col-span-2">
            <Tick checked={d.with_driver} onChange={(with_driver) => set({ with_driver })}>
              With a driver
            </Tick>
            <Tick checked={d.self_drive} onChange={(self_drive) => set({ self_drive })}>
              Drive it yourself
            </Tick>
            {r ? (
              <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
                Shown to people
              </Tick>
            ) : null}
          </div>
        </>
      )}
    />
  );
}
