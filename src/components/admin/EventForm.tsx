"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { usePosterReader } from "@/components/planner/PosterStart";
import { VENUE_VIBE_TAGS } from "@/lib/catalog";
import { guessIsActivity } from "@/lib/eventKind";
import type { FlyerDraft } from "@/lib/flyerReader";
import { guessVenue } from "@/lib/menuRead";
import { createClient } from "@/lib/supabase/client";
import type { Audience } from "@/lib/types";
import { AdminIcon } from "./AdminIcon";
import { Choices, Field, FieldGroup, Tick } from "./Field";
import { ImageField } from "./ImageField";
import { Seg } from "./Pills";
import { SaveBar } from "./SaveBar";
import { VenueBox } from "./VenueBox";
import { cameFrom, useUnsaved, venueNames } from "./adminLive";
import { BLANK, changesTo, rowOf, type Draft } from "./eventDraft";
import { dayLabel, kindFromPoster, kindsWith } from "./eventWords";

/** Another date of the event being looked at. */
export interface OtherDate {
  id: string;
  date: string;
}

const problemWith = (d: Draft) =>
  !d.title.trim()
    ? "Give it a name first."
    : !d.days.length
      ? "Choose its date first."
      : !d.place && !d.area_id
        ? "Choose its venue first, or an area if it isn't at one."
        : !d.category
          ? "Choose what kind of event it is first."
          : null;

/** Already on that day at that venue? Asked, never refused: two nights at one place are real (owner, 8 Dec 2026). */
async function addAnyway(db: SupabaseClient, d: Draft): Promise<boolean> {
  if (!d.place) return true;
  const { data } = await db.from("events").select("title, event_date, start_time").eq("venue_id", d.place.id).eq("is_active", true).in("event_date", d.days.slice(0, 60)).order("event_date");
  const same = (data ?? []) as { title: string; event_date: string; start_time: string | null }[];
  if (!same.length) return true;
  const said = same.slice(0, 6).map((e) => `• ${e.title}, ${dayLabel(e.event_date)}${e.start_time ? ` ${e.start_time.slice(0, 5)}` : ""}`);
  return window.confirm(`Already on at ${d.place.name}:\n${said.join("\n")}${same.length > 6 ? `\n…and ${same.length - 6} more` : ""}\n\nAdd this one anyway?`);
}

/**
 * One event: added, or changed. `others` are its dates still to come, which
 * a change can go to as well: a weekly night is a row a week, and fixing its
 * price a row at a time was most of the work.
 */
export function EventForm({ event, areas, others = [], note }: { event?: { id: string; draft: Draft }; areas: { id: string; name: string }[]; others?: OtherDate[]; note?: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState<Draft>(event?.draft ?? BLANK);
  const [d, setD] = useState<Draft>(saved);
  const [every, setEvery] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  useUnsaved(dirty);

  const all = others.length + 1;
  const theseIds = event ? (every ? [event.id, ...others.map((o) => o.id)] : [event.id]) : [];

  function leave() {
    router.push(cameFrom("/admin/events"));
    router.refresh();
  }

  async function save(another = false) {
    const problem = problemWith(d);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const db = createClient();
    const failed = event ? await change(db, event.id) : await add(db);
    setBusy(false);
    if (failed === false) return;
    if (failed) return setError(failed);
    if (another) {
      setSaved(BLANK);
      setD(BLANK);
      window.scrollTo({ top: 0 });
      return;
    }
    setSaved(d);
    leave();
  }

  /** A reason it failed, null when it is in, false when they thought better of it. */
  async function add(db: SupabaseClient): Promise<string | null | false> {
    if (!(await addAnyway(db, d))) return false;
    const { error } = await db.from("events").insert(d.days.map((event_date) => ({ ...rowOf(d), event_date })));
    return error?.message ?? null;
  }
  async function change(db: SupabaseClient, id: string): Promise<string | null> {
    const changed = changesTo(saved, d);
    if (Object.keys(changed).length) {
      const { error } = await db.from("events").update(changed).in("id", theseIds);
      if (error) return error.message;
    }
    // A date is one date's own, whatever else goes to the rest.
    if (d.days[0] !== saved.days[0]) {
      const { error } = await db.from("events").update({ event_date: d.days[0] }).eq("id", id);
      if (error) return error.message;
    }
    return null;
  }

  async function remove() {
    if (!event) return;
    const what = theseIds.length > 1 ? `all ${theseIds.length} dates of “${saved.title}”` : `“${saved.title}” on ${dayLabel(saved.days[0])}`;
    if (!window.confirm(`Delete ${what}? This can't be undone. Switching it off keeps it here and takes it out of the app.`)) return;
    setBusy(true);
    const { error } = await createClient().from("events").delete().in("id", theseIds);
    setBusy(false);
    if (error) return setError(error.message);
    setSaved(d);
    leave();
  }

  async function fromPoster(p: FlyerDraft, imageUrl: string) {
    const known = p.venueName ? guessVenue(p.venueName, (await venueNames()).filter((v) => !v.stay)) : null;
    // What was typed while the poster was being read stays, wherever the poster says nothing.
    setD((cur) => ({
      ...cur,
      title: p.title || cur.title,
      description: p.description || cur.description,
      category: p.title ? kindFromPoster(p.kind) : cur.category,
      place: known ? { id: known.id, name: known.name, area: known.area, area_id: known.area_id } : cur.place,
      days: p.dates.length ? [...p.dates].sort() : cur.days,
      start_time: p.time || cur.start_time,
      cost: p.costMode === "free" ? "0" : p.costMode === "paid" && p.cost ? String(p.cost) : cur.cost,
      booking_url: p.bookingUrl || cur.booking_url,
      contact_phone: p.phone || cur.contact_phone,
      audience: p.title ? p.audience : cur.audience,
      vibe_tags: p.vibes.length ? p.vibes : cur.vibe_tags,
      image_url: imageUrl,
    }));
  }

  const kind = d.kind === "auto" ? (guessIsActivity({ title: d.title, category: d.category, source_url: d.source_url }) ? "activity" : "event") : d.kind;
  const free = d.cost.trim() !== "" && Number(d.cost) === 0;

  return (
    <div className="max-w-[820px]">
      {event ? null : <Poster onRead={(p, url) => void fromPoster(p, url)} />}
      <FieldGroup title="What it is">
        <Field label="Name" wide>
          <input className="inp" value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="Kind">
          <select value={d.category} onChange={(e) => set({ category: e.target.value })}>
            {d.category ? null : <option value="">Choose one</option>}
            {kindsWith(d.category).map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Event or activity" help="An event is a night out on its own date: a party, a concert, a festival. An activity is something to book and do: a class, a workshop, bowling.">
          <EventOrActivity value={kind} onChange={(kind) => set({ kind })} />
        </Field>
        <Field label="Description" wide>
          <textarea className="ta min-h-[88px]" maxLength={400} placeholder="Who is playing, what to expect, what to wear" value={d.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
      </FieldGroup>

      <FieldGroup title="When and where">
        <Field label={d.days.length > 1 ? `${d.days.length} dates` : "Date"}>
          {event ? <input type="date" className="inp" aria-label="Date" value={d.days[0] ?? ""} onChange={(e) => set({ days: e.target.value ? [e.target.value] : [] })} /> : <Days days={d.days} onChange={(days) => set({ days })} />}
        </Field>
        <Field label="Starts">
          <input type="time" className="inp" value={d.start_time} onChange={(e) => set({ start_time: e.target.value })} />
        </Field>
        <Field label="Venue" help="Plans only use an event at a venue. If we don't have the place yet, look for it on Google from here.">
          <VenueBox value={d.place} onChange={(place) => set({ place, ...(place ? { area_id: place.area_id } : {}) })} />
        </Field>
        {d.place ? null : (
          <Field label="Or only its area">
            <select value={d.area_id} onChange={(e) => set({ area_id: e.target.value })}>
              <option value="">Choose one</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {note ? <p className="text-[13px] text-mutedbrown md:col-span-2">{note}</p> : null}
      </FieldGroup>

      <FieldGroup title="Ticket">
        <Field label="One person pays, GHS" help="Leave it empty if nobody knows yet. The event then stays out of a night of events.">
          <>
            <input className="inp tabular-nums" inputMode="decimal" aria-label="One person pays, GHS" placeholder="Not known" disabled={free} value={free ? "0" : d.cost} onChange={(e) => set({ cost: e.target.value.replace(/[^\d.]/g, "") })} />
            <Tick checked={free} onChange={(on) => set({ cost: on ? "0" : "" })}>
              Free entry
            </Tick>
          </>
        </Field>
        <Field label="Who can come" help="Only when nobody else may come in. A ladies' night with free entry for women is Everyone.">
          <WhoCanCome value={d.audience} onChange={(audience) => set({ audience })} />
        </Field>
        <Field label="Where to book" help="Used instead of the venue's own link, for this event only.">
          <input className="inp" type="url" placeholder="https://" value={d.booking_url} onChange={(e) => set({ booking_url: e.target.value })} />
        </Field>
        <Field label="Who to call" help="Shown as soon as you save, for this event only. Nobody approves it first.">
          <input className="inp" inputMode="tel" placeholder="+233" value={d.contact_phone} onChange={(e) => set({ contact_phone: e.target.value })} />
        </Field>
        <Tick checked={d.reservation_required} onChange={(reservation_required) => set({ reservation_required })}>
          You have to book
        </Tick>
      </FieldGroup>

      <FieldGroup title="How it looks">
        <div className="md:col-span-2">
          <ImageField label="Poster or picture" value={d.image_url} onChange={(image_url) => set({ image_url })} folder="events" />
        </div>
        <Field label="What it's like" wide>
          <Choices
            options={[...new Set([...VENUE_VIBE_TAGS, ...d.vibe_tags])].map((v) => ({ id: v, label: v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) }))}
            on={d.vibe_tags}
            onToggle={(id) => set({ vibe_tags: d.vibe_tags.includes(id) ? d.vibe_tags.filter((x) => x !== id) : [...d.vibe_tags, id] })}
          />
        </Field>
        <Field label="Where you found it">
          <input className="inp" type="url" placeholder="https://" value={d.source_url} onChange={(e) => set({ source_url: e.target.value })} />
        </Field>
        <Field label="In the app">
          <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
            Switched on
          </Tick>
        </Field>
      </FieldGroup>

      <SaveBar error={error} note={all > 1 ? <Seg label="Which dates to change" current={every ? "all" : "one"} onPick={(id) => setEvery(id === "all")} options={[{ id: "all", label: `All ${all} dates` }, { id: "one", label: `Only ${dayLabel(saved.days[0])}` }]} /> : null}>
        {event ? (
          <button type="button" className="btn2 btnsm !text-staletext" disabled={busy} onClick={() => void remove()}>
            Delete
          </button>
        ) : (
          <button type="button" className="btn2 btnsm" disabled={busy || !d.title.trim()} onClick={() => void save(true)}>
            Add and start another
          </button>
        )}
        <button type="button" className="btn btnsm px-7" disabled={busy || (event ? !dirty : !d.title.trim())} onClick={() => void save()}>
          {busy ? "Saving…" : event ? "Save" : d.days.length > 1 ? `Add it on ${d.days.length} dates` : "Add this event"}
        </button>
      </SaveBar>
    </div>
  );
}

export function EventOrActivity({ value, onChange }: { value: "event" | "activity"; onChange: (kind: "event" | "activity") => void }) {
  return (
    <div>
      <Seg
        label="Event or activity"
        current={value}
        onPick={(id) => onChange(id as "event" | "activity")}
        options={[
          { id: "event", label: "Event" },
          { id: "activity", label: "Activity" },
        ]}
      />
    </div>
  );
}

export function WhoCanCome({ value, onChange }: { value: Audience; onChange: (a: Audience) => void }) {
  return (
    <select aria-label="Who can come" value={value} onChange={(e) => onChange(e.target.value as Audience)}>
      <option value="everyone">Everyone</option>
      <option value="women">Ladies only</option>
      <option value="men">Men only</option>
    </select>
  );
}

/** One date, or as many as it runs on. */
function Days({ days, onChange }: { days: string[]; onChange: (days: string[]) => void }) {
  const [more, setMore] = useState(false);
  if (days.length < 2 && !more)
    return (
      <div className="flex items-center gap-1.5">
        <input type="date" className="inp min-w-0 flex-1" aria-label="Date" value={days[0] ?? ""} onChange={(e) => onChange(e.target.value ? [e.target.value] : [])} />
        {days.length ? (
          <button type="button" className="adm-quiet" onClick={() => setMore(true)}>
            <AdminIcon name="plus" size={14} /> Another
          </button>
        ) : null}
      </div>
    );
  return (
    <div>
      <div className="adm-pills mb-2">
        {days.map((day) => (
          <button key={day} type="button" className="adm-pill adm-pill-sm" aria-label={`Take off ${dayLabel(day)}`} onClick={() => onChange(days.filter((x) => x !== day))}>
            {dayLabel(day)} <AdminIcon name="x" size={13} />
          </button>
        ))}
      </div>
      {/* Not held by React: a date typed by hand passes through years like 0002 on its way to 2027. */}
      <input
        key={days.length}
        type="date"
        className="inp w-full"
        aria-label="Add a date"
        onChange={(e) => {
          const day = e.target.value;
          if (day >= new Date().toISOString().slice(0, 10) && day < "2100") onChange([...new Set([...days, day])].sort());
        }}
      />
    </div>
  );
}

/** A poster says nearly all of it, so it can fill the form in. */
function Poster({ onRead }: { onRead: (p: FlyerDraft, url: string) => void }) {
  const { state, error, busy, choose, box } = usePosterReader(onRead, "/api/admin/upload");
  return (
    <div className="adm-drop mb-6 flex flex-wrap items-center gap-3">
      <AdminIcon name="image" size={20} />
      <div className="min-w-[200px] flex-1 text-[14px]" role="status">
        {error ? (
          <span className="font-semibold text-staletext">{error}</span>
        ) : state === "uploading" ? (
          "Uploading it…"
        ) : state === "reading" ? (
          "Reading it…"
        ) : state === "done" ? (
          "Filled in from the poster. Check each box: posters leave things out."
        ) : (
          "Have its poster? It can fill this in for you."
        )}
      </div>
      <button type="button" className="btn2 btnsm" disabled={busy} onClick={choose}>
        {state === "done" ? "Another poster" : "Choose the poster"}
      </button>
      {box}
    </div>
  );
}
