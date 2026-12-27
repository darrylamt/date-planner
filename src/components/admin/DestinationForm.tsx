"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GHANA_REGIONS } from "@/lib/stays";
import { photoCredit } from "@/lib/trips";
import { Field, FieldGroup, Tick } from "./Field";
import { ImageField } from "./ImageField";
import { PinField } from "./PinField";
import { postTo } from "./Records";
import { SaveBar } from "./SaveBar";
import { cameFrom, useUnsaved } from "./adminLive";

export interface DestinationDraft {
  existing: boolean;
  slug: string;
  name: string;
  region: string;
  town: string;
  gateway_town: string;
  last_leg: string;
  lat: string;
  lng: string;
  radius_km: string;
  road_km_from_accra: string;
  blurb: string;
  highlights: string;
  best_time: string;
  hero_image: string;
  image_credit: string;
  image_license: string;
  image_source: string;
  wiki_url: string;
  notes: string;
  is_active: boolean;
  sort: string;
}

const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const orNull = (s: string) => (s.trim() ? s.trim() : null);
const slugOf = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

const problemWith = (d: DestinationDraft) =>
  !d.name.trim() || !d.slug
    ? "Give it a name first."
    : !d.region
      ? "Choose its region first."
      : d.gateway_town.trim().length < 2
        ? "Say which town buses and flights arrive at first."
        : null;

/** One destination (0101): where it is, how people get there, what to say about it and its photo. */
export function DestinationForm({ initial, towns, children }: { initial: DestinationDraft; towns: string[]; children?: React.ReactNode }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<DestinationDraft>) => setD((cur) => ({ ...cur, ...patch }));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  useUnsaved(dirty);
  const credit = photoCredit({ image_credit: orNull(d.image_credit), image_license: orNull(d.image_license), image_source: orNull(d.image_source) });

  async function save() {
    const problem = problemWith(d);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const failed = await postTo("/api/admin/trips", {
      action: "destination",
      existing: d.existing,
      slug: d.slug,
      name: d.name.trim(),
      region: d.region,
      town: orNull(d.town),
      gateway_town: d.gateway_town.trim(),
      last_leg: orNull(d.last_leg),
      lat: num(d.lat),
      lng: num(d.lng),
      radius_km: num(d.radius_km) ?? 10,
      road_km_from_accra: num(d.road_km_from_accra),
      blurb: orNull(d.blurb),
      highlights: d.highlights.split("\n").map((h) => h.trim()).filter(Boolean),
      best_time: orNull(d.best_time),
      hero_image: orNull(d.hero_image),
      image_credit: orNull(d.image_credit),
      image_license: orNull(d.image_license),
      image_source: orNull(d.image_source),
      wiki_url: orNull(d.wiki_url),
      notes: orNull(d.notes),
      is_active: d.is_active,
      sort: num(d.sort) ?? 0,
    }).catch(() => "That didn't save. Check the connection and try again.");
    setBusy(false);
    if (failed) return setError(failed);
    setSaved(d);
    router.push(cameFrom("/admin/trips"));
    router.refresh();
  }

  const box = (key: keyof DestinationDraft, placeholder?: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="inp" value={d[key] as string} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value } as Partial<DestinationDraft>)} {...more} />
  );

  return (
    <div className="max-w-[820px]">
      <datalist id="trip-towns">
        {towns.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <FieldGroup title="The place">
        <Field label="Name">
          <input className="inp" value={d.name} placeholder="Wli waterfalls" onChange={(e) => set({ name: e.target.value, ...(d.existing ? {} : { slug: slugOf(e.target.value) }) })} />
        </Field>
        <Field label="Region">
          <select value={d.region} onChange={(e) => set({ region: e.target.value })}>
            {d.region ? null : <option value="">Choose one</option>}
            {GHANA_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
        <PinField
          lat={d.lat}
          lng={d.lng}
          onPlace={(p) => {
            const region = GHANA_REGIONS.find((r) => r === p.region);
            set({ lat: p.lat == null ? d.lat : String(p.lat), lng: p.lng == null ? d.lng : String(p.lng), ...(d.region || !region ? {} : { region }) });
          }}
        />
        <Field label="Places count as there within, km" help="Stays and places to go this close to the pin belong to this destination.">
          {box("radius_km", "10", { inputMode: "decimal" })}
        </Field>
      </FieldGroup>

      <FieldGroup title="Getting there">
        <Field label="Buses and flights arrive at" help="The nearest town with a bus or a flight. Wli's is Hohoe.">
          {box("gateway_town", "Hohoe", { list: "trip-towns" })}
        </Field>
        <Field label="Town it is in or by">{box("town", "Wli", { list: "trip-towns" })}</Field>
        <Field label="The last leg, from there" wide>
          {box("last_leg", "By road from Hohoe to Wli village, then a forest walk")}
        </Field>
        <Field label="From Accra by road, km">{box("road_km_from_accra", undefined, { inputMode: "numeric" })}</Field>
        {children ? <div className="md:col-span-2">{children}</div> : null}
      </FieldGroup>

      <FieldGroup title="What people read">
        <Field label="In a sentence or two" wide>
          <textarea className="ta min-h-[72px]" maxLength={300} value={d.blurb} onChange={(e) => set({ blurb: e.target.value })} />
        </Field>
        <Field label="What people go for, one a line" wide>
          <textarea className="ta min-h-[104px]" value={d.highlights} placeholder={"Walk to the lower falls\nHike to the upper falls"} onChange={(e) => set({ highlights: e.target.value })} />
        </Field>
        <Field label="Best time to go">{box("best_time", "November to March, the dry season")}</Field>
        <Field label="Wikipedia page">{box("wiki_url", "https://", { type: "url" })}</Field>
      </FieldGroup>

      <FieldGroup title="Photo" help="A Wikimedia photo is free to use as long as its author and licence are shown with it, which the app does. Our own photos need neither.">
        <div className="md:col-span-2">
          <ImageField label="" folder="trips" value={d.hero_image} onChange={(hero_image) => set({ hero_image })} hint={credit ?? undefined} />
        </div>
        <Field label="Taken by">{box("image_credit", "Stig Nygaard")}</Field>
        <Field label="Licence">{box("image_license", "CC BY 2.0")}</Field>
        <Field label="Its page" wide>
          {box("image_source", "https://commons.wikimedia.org/wiki/File:", { type: "url" })}
        </Field>
      </FieldGroup>

      <FieldGroup title="For the team">
        <Field label="Notes" wide>
          <textarea className="ta min-h-[64px]" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        <Field label="In the app">
          <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
            Offer it in Trips
          </Tick>
        </Field>
        <Field label="Place in the list" help="Low numbers come first.">
          {box("sort", undefined, { inputMode: "numeric" })}
        </Field>
      </FieldGroup>

      <SaveBar error={error}>
        <button type="button" className="btn btnsm px-7" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? "Saving…" : d.existing ? "Save" : "Add this destination"}
        </button>
      </SaveBar>
    </div>
  );
}
