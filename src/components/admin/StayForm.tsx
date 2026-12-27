"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { PlaceDetails } from "@/lib/places";
import { GHANA_REGIONS, ROOM_TYPES, STAY_AMENITIES, STAY_KINDS, regionFromAddress } from "@/lib/stays";
import { AdminIcon } from "./AdminIcon";
import { CheckedOn, Choices, Field, FieldGroup, NumberBox, Tick } from "./Field";
import { ImageField, ImageListField } from "./ImageField";
import { PinField, type Located } from "./PinField";
import { PlacesLookup } from "./PlacesLookup";
import { postTo } from "./Records";
import { SaveBar } from "./SaveBar";
import { cameFrom, useUnsaved } from "./adminLive";
import { todayIso } from "./dates";

export interface StayRoomDraft {
  id?: string;
  name: string;
  room_type: string;
  sleeps: number;
  price_per_night_ghs: number | null;
  weekend_price_ghs: number | null;
  breakfast_included: boolean;
  units: number | null;
  notes: string | null;
  is_active: boolean;
}

export interface StayDraft {
  id: string | null;
  name: string;
  kind: string;
  region: string;
  town: string;
  address: string;
  area_id: string;
  lat: string;
  lng: string;
  google_maps_url: string;
  google_place_id: string;
  phone: string;
  whatsapp_phone: string;
  booking_url: string;
  email: string;
  description: string;
  image_url: string;
  gallery_urls: string[];
  check_in: string;
  check_out: string;
  min_nights: string;
  amenities: string[];
  activities: string;
  notes: string;
  rates_checked_on: string;
  is_active: boolean;
  rooms: StayRoomDraft[];
}

const blankRoom = (): StayRoomDraft => ({
  name: "",
  room_type: "double",
  sleeps: 2,
  price_per_night_ghs: null,
  weekend_price_ghs: null,
  breakfast_included: false,
  units: null,
  notes: null,
  is_active: true,
});

const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const orNull = (s: string) => (s.trim() ? s.trim() : null);

const problemWith = (s: StayDraft) =>
  s.name.trim().length < 2
    ? "Give it a name first."
    : num(s.lat) == null || num(s.lng) == null
      ? "Say where it is first: find it on Google, or fill in its pin."
      : !s.region
        ? "Choose its region first."
        : s.rooms.some((r) => !r.name.trim() && (r.price_per_night_ghs != null || r.weekend_price_ghs != null))
          ? "Name each kind of room first."
          : s.rooms.some((r) => r.name.trim() && !r.sleeps)
            ? "Say how many people each room sleeps first."
            : null;

/** A place to stay (0099): where it is, how to reach it, its rooms and what a night costs. */
export function StayForm({ initial, areas }: { initial: StayDraft; areas: { id: string; name: string }[] }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<StayDraft>) => setS((cur) => ({ ...cur, ...patch }));
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  useUnsaved(dirty);

  /** From Google or its pin: where it is always, the rest only where nothing has been typed. */
  function fill(p: Located) {
    setS((cur) => ({
      ...cur,
      name: cur.name || p.name || "",
      address: p.address || cur.address,
      lat: p.lat != null ? String(p.lat) : cur.lat,
      lng: p.lng != null ? String(p.lng) : cur.lng,
      google_maps_url: p.googleMapsUri ?? cur.google_maps_url,
      google_place_id: p.placeId ?? cur.google_place_id,
      phone: cur.phone || p.phone || "",
      booking_url: cur.booking_url || p.website || "",
      region: p.region ?? cur.region,
      town: p.town ?? cur.town,
    }));
  }
  const fromGoogle = (d: PlaceDetails) =>
    fill({
      placeId: d.id,
      name: d.name,
      address: d.address,
      lat: d.lat,
      lng: d.lng,
      googleMapsUri: d.googleMapsUri,
      phone: d.phone,
      website: d.website,
      region: regionFromAddress(d.addressParts),
      town: d.localities?.[0] ?? null,
    });

  async function save() {
    const problem = problemWith(s);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const failed = await postTo("/api/admin/stays", {
      action: "save",
      id: s.id,
      name: s.name.trim(),
      kind: s.kind,
      region: s.region,
      town: orNull(s.town),
      address: orNull(s.address),
      area_id: s.area_id || null,
      lat: num(s.lat),
      lng: num(s.lng),
      google_maps_url: orNull(s.google_maps_url),
      google_place_id: orNull(s.google_place_id),
      phone: orNull(s.phone),
      whatsapp_phone: orNull(s.whatsapp_phone),
      booking_url: orNull(s.booking_url),
      email: orNull(s.email),
      description: s.description.trim(),
      image_url: orNull(s.image_url),
      gallery_urls: s.gallery_urls.map((u) => u.trim()).filter(Boolean),
      check_in: orNull(s.check_in),
      check_out: orNull(s.check_out),
      min_nights: num(s.min_nights),
      amenities: s.amenities,
      activities: s.activities.split(",").map((a) => a.trim()).filter(Boolean),
      notes: orNull(s.notes),
      rates_checked_on: orNull(s.rates_checked_on),
      is_active: s.is_active,
      rooms: s.rooms.filter((r) => r.name.trim()).map((r) => ({ ...r, name: r.name.trim(), notes: r.notes?.trim() || null })),
    }).catch(() => "That didn't save. Check the connection and try again.");
    setBusy(false);
    if (failed) return setError(failed);
    setSaved(s);
    router.push(cameFrom("/admin/stays"));
    router.refresh();
  }

  return (
    <div className="max-w-[820px]">
      <PlacesLookup key={initial.id ?? "new"} initialName={s.name} linkedPlaceId={s.google_place_id || null} onApply={fromGoogle} />

      <FieldGroup title="The place">
        <Field label="Name">
          <input className="inp" value={s.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Kind">
          <select value={s.kind} onChange={(e) => set({ kind: e.target.value })}>
            {STAY_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description" wide>
          <textarea className="ta min-h-[88px]" maxLength={2000} placeholder="What it is like, who it suits, what makes it worth the trip" value={s.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <Field label="In the app" help="Take the tick off only if the place has closed.">
          <Tick checked={s.is_active} onChange={(is_active) => set({ is_active })}>
            Open for guests
          </Tick>
        </Field>
      </FieldGroup>

      <FieldGroup title="Where it is">
        <PinField lat={s.lat} lng={s.lng} onPlace={fill} />
        <Field label="Address">
          <input className="inp" value={s.address} onChange={(e) => set({ address: e.target.value })} />
        </Field>
        <Field label="Region">
          <select value={s.region} onChange={(e) => set({ region: e.target.value })}>
            {s.region ? null : <option value="">Choose one</option>}
            {GHANA_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Town">
          <input className="inp" value={s.town} placeholder="Wli, Busua, Akosombo" onChange={(e) => set({ town: e.target.value })} />
        </Field>
        <Field label="Area" help="Worked out from the pin if you leave it.">
          <select value={s.area_id} onChange={(e) => set({ area_id: e.target.value })}>
            <option value="">From its pin</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      </FieldGroup>

      <FieldGroup
        title="Rooms and prices"
        end={
          <button
            type="button"
            className="btn2 btnsm"
            // Its first prices are today's, until somebody says otherwise.
            onClick={() => set({ rooms: [...s.rooms, blankRoom()], rates_checked_on: s.rates_checked_on || todayIso() })}
          >
            <AdminIcon name="plus" size={15} /> Add a room
          </button>
        }
      >
        <div className="md:col-span-2">
          {s.rooms.map((r, i) => (
            <Room
              key={r.id ?? `new-${i}`}
              r={r}
              onChange={(patch) => setS((cur) => ({ ...cur, rooms: cur.rooms.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))}
              onRemove={() => set({ rooms: s.rooms.filter((_, j) => j !== i) })}
            />
          ))}
          {s.rooms.length ? null : <div className="adm-empty">No rooms yet, so it can&apos;t go in a trip.</div>}
        </div>
        {s.rooms.length ? <CheckedOn label="Prices checked on" help="The day the place gave you these prices." value={s.rates_checked_on} onChange={(rates_checked_on) => set({ rates_checked_on })} /> : null}
        <Field label="Shortest stay, nights">
          <input className="inp" inputMode="numeric" placeholder="1" value={s.min_nights} onChange={(e) => set({ min_nights: e.target.value })} />
        </Field>
        <Field label="Check in from">
          <input type="time" className="inp" value={s.check_in} onChange={(e) => set({ check_in: e.target.value })} />
        </Field>
        <Field label="Check out by">
          <input type="time" className="inp" value={s.check_out} onChange={(e) => set({ check_out: e.target.value })} />
        </Field>
      </FieldGroup>

      <FieldGroup title="How to reach it">
        <Field label="Phone">
          <input className="inp" inputMode="tel" placeholder="+233" value={s.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="WhatsApp">
          <input className="inp" inputMode="tel" placeholder="+233" value={s.whatsapp_phone} onChange={(e) => set({ whatsapp_phone: e.target.value })} />
        </Field>
        <Field label="Website or booking link">
          <input className="inp" type="url" placeholder="https://" value={s.booking_url} onChange={(e) => set({ booking_url: e.target.value })} />
        </Field>
        <Field label="Email">
          <input className="inp" type="email" value={s.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      </FieldGroup>

      <FieldGroup title="Pictures">
        <div className="md:col-span-2">
          <ImageField label="Cover" folder="stays" value={s.image_url} onChange={(image_url) => set({ image_url })} />
        </div>
        <div className="md:col-span-2">
          <ImageListField label="After the cover, in this order" folder="stays" values={s.gallery_urls} onChange={(gallery_urls) => set({ gallery_urls })} />
        </div>
      </FieldGroup>

      <FieldGroup title="What it has">
        <div className="md:col-span-2">
          <Choices
            options={STAY_AMENITIES.map((a) => ({ id: a.id, label: a.label }))}
            on={s.amenities}
            onToggle={(id) => set({ amenities: s.amenities.includes(id) ? s.amenities.filter((x) => x !== id) : [...s.amenities, id] })}
          />
        </div>
        <Field label="Things to do there, with commas between" wide>
          <input className="inp" placeholder="Canopy walk, kayaking, bonfire nights" value={s.activities} onChange={(e) => set({ activities: e.target.value })} />
        </Field>
        <Field label="Notes for the team" wide>
          <textarea className="ta min-h-[64px]" value={s.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </FieldGroup>

      <SaveBar error={error}>
        <button type="button" className="btn btnsm px-7" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? "Saving…" : s.id ? "Save" : "Add this stay"}
        </button>
      </SaveBar>
    </div>
  );
}

/**
 * One kind of room, and what a night in it costs. A line each on a computer,
 * under one set of names, so a hotel's fourteen prices can be gone down in one
 * go; what is seldom changed is folded, and says what is in it.
 */
function Room({ r, onChange, onRemove }: { r: StayRoomDraft; onChange: (patch: Partial<StayRoomDraft>) => void; onRemove: () => void }) {
  const what = r.name.trim() || "this room";
  const rest = [r.breakfast_included && "Breakfast included", r.units && `${r.units} of them`, r.notes?.trim()].filter(Boolean).join(" · ");
  const box = (label: string, children: ReactNode, wide?: boolean) => (
    <div className={`flex min-w-0 flex-col ${wide ? "col-span-2 md:col-span-1" : ""}`}>
      <span className="flbl adm-room-name" aria-hidden>
        {label}
      </span>
      {children}
    </div>
  );
  return (
    <div className="adm-room">
      {box("Room", <input className="inp" aria-label="Room" placeholder="Deluxe double" value={r.name} onChange={(e) => onChange({ name: e.target.value })} />, true)}
      {box(
        "Type",
        <select aria-label={`Type of ${what}`} value={r.room_type} onChange={(e) => onChange({ room_type: e.target.value })}>
          {ROOM_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      )}
      {box("Sleeps", <NumberBox whole label={`How many ${what} sleeps`} value={r.sleeps || null} onChange={(n) => onChange({ sleeps: n ?? 0 })} />)}
      {box("A night, GHS", <NumberBox label={`A night in ${what}, GHS`} placeholder="Not known" value={r.price_per_night_ghs} onChange={(price_per_night_ghs) => onChange({ price_per_night_ghs })} />)}
      {box("Weekend, GHS", <NumberBox label={`A weekend night in ${what}, GHS`} placeholder="The same" value={r.weekend_price_ghs} onChange={(weekend_price_ghs) => onChange({ weekend_price_ghs })} />)}
      <button type="button" className="adm-icon-btn adm-room-x" aria-label={`Remove ${what}`} title="Remove" onClick={onRemove}>
        <AdminIcon name="x" size={16} />
      </button>
      <details className="adm-fold adm-room-more">
        <summary>
          <span className="truncate">{rest || "Breakfast, notes"}</span>
        </summary>
        <div className="mt-1 grid grid-cols-1 items-end gap-x-4 gap-y-3 pb-2 md:grid-cols-[auto_120px_minmax(0,1fr)]">
          <Tick checked={r.breakfast_included} onChange={(breakfast_included) => onChange({ breakfast_included })}>
            Breakfast included
          </Tick>
          <Field label="How many of them">
            <NumberBox whole label={`How many of ${what}`} placeholder="Not known" value={r.units} onChange={(units) => onChange({ units })} />
          </Field>
          <Field label="Notes">
            <input className="inp" placeholder="Sea view, shared bathroom" value={r.notes ?? ""} onChange={(e) => onChange({ notes: e.target.value })} />
          </Field>
        </div>
      </details>
    </div>
  );
}
