"use client";

import { createClient } from "@/lib/supabase/client";
import { addDays } from "@/lib/lineupText";
import { fold } from "@/lib/fold";
import { EventBox, type UpcomingEvent } from "./EventBox";
import { Field, Tick } from "./Field";
import { Seg } from "./Pills";
import { Records } from "./Records";
import { VenueBox, type Place } from "./VenueBox";
import { dateLabel, todayIso } from "./dates";

export interface Featured {
  id: string;
  venue_id: string;
  venue: string;
  area: string | null;
  /** The night there the slot is for, if it is for one (0104). The card shows it and opens it. */
  event: string | null;
  starts_on: string;
  ends_on: string;
  headline: string | null;
  is_paid: boolean;
  sort: number;
}

interface Draft {
  kind: string;
  venue: Place | null;
  event: UpcomingEvent | null;
  starts_on: string;
  ends_on: string;
  headline: string;
  is_paid: boolean;
}

/** What the Monday refill puts on starts here, so whatever was put on by hand comes first (featuredRefill.ts). */
const ITS_OWN = 100;
const nameOf = (f: Featured) => f.event ?? f.venue;
const whereOf = (f: Featured) => (f.event ? [f.venue, f.area].filter(Boolean).join(", ") : f.area);
const when = (f: Featured) => `${dateLabel(f.starts_on)} – ${dateLabel(f.ends_on)}`;

/**
 * Who is on the app's home screen, and until when.
 *
 * The only place where being seen is bought rather than earned, so it has a
 * table and a page of its own and is no mark on the venue. No plan reads it.
 */
export function FeaturedShelf({ rows }: { rows: Featured[] }) {
  const today = todayIso();
  const save = async (d: Draft, f: Featured | null) => {
    const db = createClient();
    const row = { starts_on: d.starts_on, ends_on: d.ends_on, headline: d.headline.trim() || null, is_paid: d.is_paid };
    if (f) return (await db.from("featured_venues").update(row).eq("id", f.id)).error?.message ?? null;
    const { data } = await db.auth.getSession();
    const { error } = await db.from("featured_venues").insert({
      ...row,
      venue_id: d.kind === "event" ? d.event!.venue_id : d.venue!.id,
      event_id: d.kind === "event" ? d.event!.id : null,
      /*
       * Who put it there. A row without a name is one of the shelf's own, and
       * the Monday refill takes one of those as "this week's are on already":
       * a place added by hand for a Monday left the shelf with only itself.
       */
      created_by: data.session?.user.id ?? null,
      sort: rows.filter((r) => r.sort < ITS_OWN && r.ends_on >= today).reduce((n, r) => Math.max(n, r.sort + 1), 0),
    });
    return error?.message ?? null;
  };

  return (
    <Records<Featured, Draft>
      rows={rows}
      id={(f) => f.id}
      unit={["card", "cards"]}
      placeholder="Place, event or area"
      match={(f, needle) => fold(`${f.event ?? ""} ${f.venue} ${f.area ?? ""}`).includes(needle)}
      filters={[
        { id: "now", label: "On now", test: (f) => f.starts_on <= today && f.ends_on >= today },
        { id: "next", label: "Coming up", test: (f) => f.starts_on > today },
        { id: "over", label: "Finished", test: (f) => f.ends_on < today },
      ]}
      add="Feature something"
      columns={[
        { label: "On the shelf", cell: nameOf },
        { label: "Where", cell: whereOf },
        { label: "Dates", cell: when, className: "whitespace-nowrap" },
        { label: "What the card says", cell: (f) => (f.headline ? <span className="line-clamp-1">{f.headline}</span> : null) },
      ]}
      under={(f) => [whereOf(f), when(f)].filter(Boolean).join(" · ")}
      tags={(f) => (f.is_paid ? <span className="badge b-ok">Promoted</span> : null)}
      dim={(f) => f.ends_on < today}
      empty="Nothing on it. The app leaves the shelf out until there is."
      title={nameOf}
      note={whereOf}
      draft={(f) => ({
        kind: "place",
        venue: null,
        event: null,
        starts_on: f?.starts_on ?? today,
        ends_on: f?.ends_on ?? addDays(today, 6),
        headline: f?.headline ?? "",
        is_paid: f?.is_paid ?? false,
      })}
      form={(d, set, f) => (
        <>
          {f ? null : (
            <>
              <div className="md:col-span-2">
                <Seg
                  label="What to feature"
                  options={[
                    { id: "place", label: "A place" },
                    { id: "event", label: "An event" },
                  ]}
                  current={d.kind}
                  onPick={(kind) => set({ kind })}
                />
              </div>
              <Field label={d.kind === "event" ? "Event" : "Place"} wide>
                {d.kind === "event" ? (
                  <EventBox
                    value={d.event}
                    // Until its day, so the shelf never shows a night that has passed.
                    onChange={(event) => set({ event, ...(event ? { ends_on: event.date, starts_on: d.starts_on > event.date ? today : d.starts_on } : {}) })}
                  />
                ) : (
                  <VenueBox label="Place" value={d.venue} onChange={(venue) => set({ venue })} />
                )}
              </Field>
            </>
          )}
          <Field label="From">
            <input type="date" className="inp" value={d.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
          </Field>
          <Field label="Until">
            <input type="date" className="inp" value={d.ends_on} onChange={(e) => set({ ends_on: e.target.value })} />
          </Field>
          <Field label="What the card says" wide help="One line. Left empty, the card uses the place's own description.">
            <input className="inp" maxLength={120} placeholder="Live band every Friday" value={d.headline} onChange={(e) => set({ headline: e.target.value })} />
          </Field>
          <div className="md:col-span-2">
            <Tick checked={d.is_paid} onChange={(is_paid) => set({ is_paid })}>
              They paid, so the card says “Promoted”
            </Tick>
          </div>
        </>
      )}
      problem={(d, f) => {
        if (!f && d.kind === "event" && !d.event) return "Choose the event.";
        if (!f && d.kind === "place" && !d.venue) return "Choose the place.";
        if (!d.starts_on || !d.ends_on) return "It needs both dates.";
        if (d.ends_on < d.starts_on) return "It ends before it starts.";
        // The same place twice on one shelf is two cards beside each other.
        const twice = !f && d.kind === "place" ? rows.find((r) => r.venue_id === d.venue!.id && !r.event && r.starts_on <= d.ends_on && r.ends_on >= d.starts_on) : null;
        return twice ? `${twice.venue} is on the shelf until ${dateLabel(twice.ends_on)} already.` : null;
      }}
      save={save}
      remove={{
        ask: (f) => `Take ${nameOf(f)} off the shelf?`,
        run: async (f) => (await createClient().from("featured_venues").delete().eq("id", f.id)).error?.message ?? null,
      }}
    />
  );
}
