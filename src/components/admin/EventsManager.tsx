"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_PAGE_SIZE, Pager, SearchBox, usePagedRows } from "./TableControls";
import { createClient } from "@/lib/supabase/client";
import { Toast } from "@/components/Toast";
import type { Area, EventRow } from "@/lib/types";
import { ImageField } from "./ImageField";
import { PosterStart } from "@/components/planner/PosterStart";
import { guessVenue } from "@/lib/menuRead";
import { PlaceAdder } from "./PlaceAdder";
import { VenuePicker } from "./VenuePicker";
import { fold } from "@/lib/fold";
import { guessIsActivity, isActivity } from "@/lib/eventKind";

const CATEGORIES = ["live_music", "sip_and_paint", "festival", "run_club", "workshop", "film_night", "other"];

const EMPTY = {
  title: "",
  description: "",
  area_id: "",
  venue_id: "",
  event_date: "",
  start_time: "",
  cost_ghs: "",
  category: "live_music",
  source_url: "",
  image_url: "",
  contact_phone: "",
  vibe_tags: "",
  reservation_required: false,
  booking_url: "",
  audience: "everyone",
  /*
   * Event or activity (0122; owner, 9 Dec 2026: a painting class is an
   * activity, a rave or a party is an event). "auto" leaves it to the
   * database's guess (guess_is_activity), worked out again on save.
   */
  kind: "auto" as "auto" | "event" | "activity",
};

export function EventsManager({
  events,
  areas,
  venues,
}: {
  events: EventRow[];
  areas: Area[];
  venues: { id: string; name: string; area_id: string }[];
}) {
  const router = useRouter();
  // Venues added from Google here join the list at once, without a reload.
  const [venueList, setVenueList] = useState(venues);
  // And a new area Google's address created, so the area below can show it.
  const [areaList, setAreaList] = useState(areas);
  const areaOfVenue = (id: string) => venueList.find((v) => v.id === id)?.area_id;
  const supabase = createClient();
  const [form, setForm] = useState({ ...EMPTY, area_id: areas[0]?.id ?? "" });
  const [editingId, setEditingId] = useState<string | null>(null);
  /*
   * Every day a poster lists, when it lists more than one: an exhibition runs
   * for weeks, and the form holds one date. Saving a new event adds a row for
   * each (as the planner's own editor does); editing changes one row only.
   */
  const [posterDates, setPosterDates] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // Whether migration 0122 is in: rows come from select("*"), so the key is there exactly when it is.
  const hasKind = events.some((e) => "is_activity" in e);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /*
   * Over is over, whatever the switch says.
   *
   * The planner only ever reads the plan's own date and drops a night that
   * has already started, so a finished event can never reach a plan. The list
   * is where it lingered, reading "Active" about something that happened last
   * month; it now says Past, and sits at the end.
   */
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const nowTime = now.toISOString().slice(11, 16);
  const isPast = (e: EventRow) =>
    e.event_date < today || (e.event_date === today && !!e.start_time && e.start_time.slice(0, 5) <= nowTime);
  const ordered = [...events.filter((e) => !isPast(e)), ...events.filter(isPast)];

  const paged = usePagedRows(ordered, (e, needle) => {
    const area = areas.find((a) => a.id === e.area_id)?.name ?? "";
    return (
      fold(e.title).includes(needle) ||
      e.event_date.includes(needle) ||
      fold(area).includes(needle)
    );
  });

  function startEdit(e: EventRow) {
    setPosterDates([]);
    setEditingId(e.id);
    setForm({
      title: e.title,
      description: e.description ?? "",
      area_id: e.area_id,
      venue_id: e.venue_id ?? "",
      event_date: e.event_date,
      start_time: e.start_time?.slice(0, 5) ?? "",
      cost_ghs: e.cost_ghs === null ? "" : String(e.cost_ghs),
      category: e.category,
      source_url: e.source_url ?? "",
      image_url: e.image_url ?? "",
      contact_phone: e.contact_phone ?? "",
      vibe_tags: (e.vibe_tags ?? []).join(", "),
      reservation_required: e.reservation_required ?? false,
      booking_url: e.booking_url ?? "",
      audience: e.audience ?? "everyone",
      kind: typeof e.is_activity === "boolean" ? (e.is_activity ? "activity" : "event") : "auto",
    });
  }

  async function save() {
    /*
     * Already on Duro that day at this venue? (owner, 8 Dec 2026: catch
     * duplicates.) Asked, not blocked: two nights at one place are real.
     */
    if (!editingId && form.venue_id) {
      const days = posterDates.length > 1 ? posterDates.filter((d) => d >= form.event_date) : [form.event_date];
      const { data: same } = await supabase
        .from("events")
        .select("title, event_date, start_time")
        .eq("venue_id", form.venue_id)
        .eq("is_active", true)
        .in("event_date", days.slice(0, 60));
      const list = (same ?? []) as { title: string; event_date: string; start_time: string | null }[];
      if (
        list.length &&
        !confirm(
          `Already on Duro at this venue:\n${list
            .slice(0, 6)
            .map((e) => `• ${e.title}, ${e.event_date}${e.start_time ? ` ${e.start_time.slice(0, 5)}` : ""}`)
            .join("\n")}${list.length > 6 ? `\n…and ${list.length - 6} more` : ""}\n\nAdd this one anyway?`,
        )
      )
        return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      title: form.title,
      /*
       * Sent only where the column exists or somebody wrote one. Until
       * migration 0058 runs, naming the column fails the whole save, and an
       * event with no description should not be what breaks the admin.
       * Rows come from select("*"), so the key is there exactly when it is.
       */
      ...(form.description.trim() || events.some((e) => "description" in e)
        ? { description: form.description.trim() || null }
        : {}),
      area_id: form.area_id,
      venue_id: form.venue_id || null,
      event_date: form.event_date,
      start_time: form.start_time || null,
      cost_ghs: form.cost_ghs === "" ? null : Number(form.cost_ghs),
      category: form.category,
      source_url: form.source_url || null,
      image_url: form.image_url.trim() || null,
      /*
       * Written live, not into the approval queue.
       *
       * venues.phone earns its queue: migrations 0013, 0014 and 0028 exist
       * because those numbers were read off Instagram and Google Maps, and a
       * wrong one sends somebody to a stranger with a message signed "sent
       * via Duro". A number attached to a single event is given by whoever
       * is running it, and expires with the event, so there is no queue for
       * it to sit in and no listing for it to leak onto.
       */
      contact_phone: form.contact_phone.trim() || null,
      /*
       * The event's own tags, not the venue's.
       *
       * A warehouse is not "loud" on a Tuesday and is on the night of the
       * rave. Empty is left empty rather than copied from the venue, so the
       * planner can tell "nobody said" from "the same as usual".
       */
      vibe_tags: form.vibe_tags
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      reservation_required: form.reservation_required,
      booking_url: form.booking_url.trim() || null,
      // Only once migration 0067 is in, or when it matters: naming a column
      // the database lacks fails the whole save.
      ...(form.audience !== "everyone" || events.some((e) => "audience" in e) ? { audience: form.audience } : {}),
      // Only once 0122 is in. "auto" sends null, which the trigger turns into its guess.
      ...(hasKind ? { is_activity: form.kind === "auto" ? null : form.kind === "activity" } : {}),
    };
    // A new event from a poster with several days: one row a day, starting from the date in the form.
    const days = !editingId && posterDates.length > 1 ? posterDates.filter((d) => d >= form.event_date) : [];
    const q = editingId
      ? supabase.from("events").update(payload).eq("id", editingId)
      : days.length > 1
        ? supabase.from("events").insert(days.map((event_date) => ({ ...payload, event_date })))
        : supabase.from("events").insert(payload);
    const { error } = await q;
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setForm({ ...EMPTY, area_id: areas[0]?.id ?? "" });
    setEditingId(null);
    setPosterDates([]);
    setToast(days.length > 1 ? `Event saved on ${days.length} days` : "Event saved");
    setTimeout(() => setToast(null), 1800);
    router.refresh();
  }

  async function toggleActive(e: EventRow) {
    await supabase.from("events").update({ is_active: !e.is_active }).eq("id", e.id);
    router.refresh();
  }

  async function remove(e: EventRow) {
    if (!confirm(`Delete "${e.title}"?`)) return;
    await supabase.from("events").delete().eq("id", e.id);
    router.refresh();
  }

  return (
    <div className="max-w-[860px]">
      <h1 className="font-display text-[24px] font-bold">Events</h1>
      <div className="text-[14px] text-mutedbrown">
        Live music, sip &amp; paint, festivals, what makes a date memorable.
      </div>

      {/* A poster read into the form below (Gemini). The planner portal's card, in its own colours. */}
      <div className="planner mt-5">
        <PosterStart
          compact
          uploadUrl="/api/admin/upload"
          onDraft={(p, imageUrl) => {
            const venue = p.venueName ? guessVenue(p.venueName, venueList) : null;
            setForm({
              ...form,
              title: p.title || form.title,
              description: p.description || form.description,
              venue_id: venue?.id ?? form.venue_id,
              // The venue's own area, as choosing it by hand does.
              area_id: (venue && areaOfVenue(venue.id)) || form.area_id,
              event_date: p.dates[0] ?? form.event_date,
              start_time: p.time || form.start_time,
              cost_ghs: p.costMode === "free" ? "0" : p.costMode === "paid" && p.cost ? String(p.cost) : form.cost_ghs,
              category: CATEGORIES.includes(p.kind) ? p.kind : p.title ? "other" : form.category,
              image_url: imageUrl,
              contact_phone: p.phone || form.contact_phone,
              vibe_tags: p.vibes.length ? p.vibes.join(", ") : form.vibe_tags,
              booking_url: p.bookingUrl || form.booking_url,
              audience: p.title ? p.audience : form.audience,
            });
            // Several days (an exhibition, a run of nights): all of them are saved with the event.
            setPosterDates(editingId ? [] : p.dates);
            if (p.dates.length > 1 && !editingId)
              setToast(
                p.runsUntil
                  ? `Runs until ${p.runsUntil}: saving adds it on ${p.dates.length} days, from ${p.dates[0]}.`
                  : `The poster lists ${p.dates.length} dates. Saving adds it on each.`,
              );
          }}
        />
      </div>

      {/* Add / edit form */}
      <div className="card mt-4 grid gap-3 p-5 md:grid-cols-3">
        <div className="md:col-span-2">
          <span className="flbl">Title</span>
          <input className="inp h-[42px]" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        {hasKind ? (
          <div>
            <span className="flbl">Event or activity</span>
            <select
              className="inp h-[42px]"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })}
            >
              <option value="auto">Guess from the title ({guessIsActivity(form) ? "activity" : "event"})</option>
              <option value="event">Event: a rave, party, gig, festival, DJ set</option>
              <option value="activity">Activity: a class, workshop, session, go-karting</option>
            </select>
          </div>
        ) : null}
        <div>
          <span className="flbl">Category</span>
          <select className="inp h-[42px]" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
        {/*
          What the night is, in a sentence or two. The title says "Jazz at
          Bistro 22"; this says who is playing and whether it is dinner with a
          band or a band with a bar.
        */}
        <div className="md:col-span-3">
          <span className="flbl">Description</span>
          <textarea
            className="inp min-h-[72px] py-2"
            maxLength={400}
            placeholder="Who is playing, what to expect, what to wear"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
        {/*
          The venue first, and its area follows: an event at Skybar is in
          Skybar's area, and choosing both by hand was two chances to get it
          wrong. A place we do not hold yet is added from Google right here.
          The area stays editable for an event with no venue.
        */}
        <div className="md:col-span-2">
          <span className="flbl">Venue (optional)</span>
          <VenuePicker
            venues={venueList}
            areaName={(id) => areaList.find((a) => a.id === id)?.name}
            value={form.venue_id}
            onChange={(id) => setForm((cur) => ({ ...cur, venue_id: id, area_id: (id && areaOfVenue(id)) || cur.area_id }))}
          />
          <PlaceAdder
            onAdded={(v) => {
              setVenueList((cur) => (cur.some((x) => x.id === v.id) ? cur : [...cur, { id: v.id, name: v.name, area_id: v.area_id }].sort((a, b) => a.name.localeCompare(b.name))));
              if (!areaList.some((a) => a.id === v.area_id)) {
                setAreaList((cur) => [...cur, { id: v.area_id, name: v.area_name } as Area].sort((a, b) => a.name.localeCompare(b.name)));
              }
              setForm((cur) => ({ ...cur, venue_id: v.id, area_id: v.area_id }));
              setToast(v.created ? `Added ${v.name} (${v.area_name}) from Google.` : `${v.name} was already one of ours, so it is chosen.`);
            }}
          />
        </div>
        <div>
          <span className="flbl">Area</span>
          <select className="inp h-[42px]" value={form.area_id} onChange={(e) => setForm({ ...form, area_id: e.target.value })}>
            {areaList.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {form.venue_id ? <div className="mt-1 text-[12px] text-mutedbrown">Filled from the venue.</div> : null}
        </div>
        <div>
          <span className="flbl">Date</span>
          <input type="date" className="inp h-[42px]" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
        </div>
        <div>
          <span className="flbl">Start time</span>
          <input type="time" className="inp h-[42px]" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
        </div>
        <div>
          <span className="flbl">Ticket (GHS)</span>
          <input
            type="number"
            className="inp h-[42px] font-mono"
            placeholder="0 if free"
            value={form.cost_ghs}
            onChange={(e) => setForm({ ...form, cost_ghs: e.target.value })}
          />
          {/* This said "blank = free" and blank has never meant free: it
              writes null, and matching.ts reads null as unpriced, which
              withholds a menu-less venue from the shortfall entirely. */}
          <span className="mt-1.5 block text-[12px] text-mutedbrown">
            0 is free. Blank is unknown, and keeps the venue out of budgeted plans.
          </span>
        </div>
        <div>
          <span className="flbl">Source URL</span>
          <input className="inp h-[42px]" value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} />
        </div>
        <div>
          <span className="flbl">Vibe tags</span>
          <input
            className="inp h-[42px]"
            placeholder="loud, outdoor, live band"
            value={form.vibe_tags}
            onChange={(e) => setForm({ ...form, vibe_tags: e.target.value })}
          />
          <span className="mt-1.5 block text-[12px] text-mutedbrown">
            Commas. What this night is like, not what the place usually is.
          </span>
        </div>
        <div>
          <span className="flbl">Booking page</span>
          <input
            className="inp h-[42px]"
            placeholder="https://..."
            value={form.booking_url}
            onChange={(e) => setForm({ ...form, booking_url: e.target.value })}
          />
          {/* Ahead of the venue's own link and both its numbers: a ticketed
              night at a restaurant is not booked through the restaurant. */}
          <span className="mt-1.5 block text-[12px] text-mutedbrown">
            Used instead of the venue&apos;s, for this night only.
          </span>
        </div>
        <div>
          <span className="flbl">Who can come</span>
          <select className="inp h-[42px]" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="everyone">Everyone</option>
            <option value="women">Ladies only</option>
            <option value="men">Men only</option>
          </select>
          <span className="mt-1.5 block text-[12px] text-mutedbrown">
            Only when nobody else can come. A ladies&apos; night with free entry for women is Everyone.
          </span>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 pb-2 text-[14px]">
            <input
              type="checkbox"
              checked={form.reservation_required}
              onChange={(e) => setForm({ ...form, reservation_required: e.target.checked })}
            />
            Needs booking
          </label>
        </div>
        <div>
          <span className="flbl">Who to call about it</span>
          <input
            className="inp h-[42px] font-mono"
            inputMode="tel"
            placeholder="+233 ..."
            value={form.contact_phone}
            onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
          />
          {/* Every other phone field in this admin writes to a queue. This
              one does not, and there is no way to tell by looking. */}
          <span className="mt-1.5 block text-[12px] text-mutedbrown">
            Live immediately, no approval. This event only.
          </span>
        </div>
        {/*
          The poster. An event is the one stop where the venue's usual
          photograph is a picture of the wrong thing, and a poster almost
          always exists as a file on somebody's phone rather than as a URL.
        */}
        <div className="md:col-span-3">
          <ImageField
            label="Poster or picture"
            value={form.image_url}
            onChange={(image_url) => setForm({ ...form, image_url })}
            folder="events"
            hint="Shown first on the stop, ahead of the venue's own picture"
          />
        </div>
        <div className="flex items-end gap-2 md:col-span-3">
          <button
            className="btn btnsm px-7"
            onClick={save}
            disabled={busy || !form.title.trim() || !form.event_date}
          >
            {editingId ? "Update event" : posterDates.filter((d) => d >= form.event_date).length > 1 ? `Add on ${posterDates.filter((d) => d >= form.event_date).length} days` : "Add event"}
          </button>
          {editingId && (
            <button
              className="btn2 btnsm"
              onClick={() => {
                setEditingId(null);
                setPosterDates([]);
                setForm({ ...EMPTY, area_id: areas[0]?.id ?? "" });
              }}
            >
              Cancel
            </button>
          )}
        </div>
        {error && <div className="why not-italic text-staletext md:col-span-3">{error}</div>}
      </div>

      {/* List */}
      {events.length > ADMIN_PAGE_SIZE ? (
        <div className="mt-6">
          <SearchBox
            value={paged.query}
            onChange={paged.setQuery}
            placeholder="Search title, date or area"
          />
        </div>
      ) : null}

      <div className="mt-6 overflow-x-auto">
        <table className="tbl w-full">
          <thead>
            <tr>
              <th>Event</th>
              <th>Date</th>
              <th>Area</th>
              <th>Ticket</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {paged.pageRows.map((e) => (
              <tr key={e.id} className={e.is_active && !isPast(e) ? "" : "opacity-50"}>
                <td className="font-bold">
                  {e.title}
                  {isActivity(e) ? (
                    <span className="ml-2 rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-bold text-mutedbrown">Activity</span>
                  ) : null}
                  {e.audience && e.audience !== "everyone" ? (
                    <span className="ml-2 rounded-full bg-flame/15 px-2 py-0.5 text-[11px] font-bold text-flame">
                      {e.audience === "women" ? "Ladies only" : "Men only"}
                    </span>
                  ) : null}
                </td>
                <td className="font-mono">{e.event_date}</td>
                <td>{areas.find((a) => a.id === e.area_id)?.name ?? "anywhere"}</td>
                <td className="font-mono">{e.cost_ghs === null ? "free" : `GHS ${e.cost_ghs}`}</td>
                <td>
                  <span className={`badge ${e.is_active && !isPast(e) ? "b-ok" : "b-stale"}`}>
                    {isPast(e) ? "Past" : e.is_active ? "Active" : "Hidden"}
                  </span>
                </td>
                <td className="whitespace-nowrap">
                  <button className="font-semibold text-flame hover:text-flame-dark" onClick={() => startEdit(e)}>
                    Edit
                  </button>
                  <button className="ml-3 font-semibold text-mutedbrown hover:text-ink" onClick={() => toggleActive(e)}>
                    {e.is_active ? "Hide" : "Show"}
                  </button>
                  <button className="ml-3 font-semibold text-staletext hover:underline" onClick={() => remove(e)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {paged.total === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-mutedbrown">
                  {paged.query ? `No event matches “${paged.query}”.` : "No events yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pager
        page={paged.page}
        pageCount={paged.pageCount}
        start={paged.start}
        count={paged.pageRows.length}
        total={paged.total}
        unit="events"
        onGoTo={paged.goTo}
      />

      {toast && <Toast message={toast} />}
    </div>
  );
}
