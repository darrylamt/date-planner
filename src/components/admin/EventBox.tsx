"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchAllRows } from "@/lib/fetchAll";
import { foldIncludes } from "@/lib/fold";
import { FindBox, Found } from "./FindBox";
import { dayLabel, todayIso } from "./dates";

/** An event at a venue we have, and its next date. */
export interface UpcomingEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  venue_id: string;
  venue: string;
}

/** Asked for when the first box is opened, and kept for the visit. */
let coming: Promise<UpcomingEvent[]> | null = null;
function comingUp(): Promise<UpcomingEvent[]> {
  coming ??= (async () => {
    const db = createClient();
    type Row = { id: string; title: string; event_date: string; start_time: string | null; venue_id: string; venues: { name: string; areas: { name: string } | null } | null };
    const rows = await fetchAllRows<Row>(
      (a, b) =>
        db
          .from("events")
          .select("id, title, event_date, start_time, venue_id, venues(name, areas(name))")
          .eq("is_active", true)
          .gte("event_date", todayIso())
          .not("venue_id", "is", null)
          .order("event_date")
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>
    );
    // One line a night, however many dates it has: the next.
    const next = new Map<string, UpcomingEvent>();
    for (const e of rows) {
      const key = `${e.title.trim().toLowerCase()}|${e.venue_id}`;
      if (!next.has(key)) next.set(key, { id: e.id, title: e.title, date: e.event_date, time: (e.start_time ?? "").slice(0, 5), venue_id: e.venue_id, venue: [e.venues?.name, e.venues?.areas?.name].filter(Boolean).join(", ") });
    }
    return [...next.values()];
  })().catch((e) => {
    coming = null;
    throw e;
  });
  return coming;
}

/** Which event: typed and pressed, the way a venue is (VenueBox). What is on soonest shows before anything is typed. */
export function EventBox({ value, onChange, label = "Event" }: { value: UpcomingEvent | null; onChange: (e: UpcomingEvent | null) => void; label?: string }) {
  const [changing, setChanging] = useState(false);
  const [all, setAll] = useState<UpcomingEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  if (value && !changing) return <Found name={value.title} more={dayLabel(value.date)} label={label} onChange={() => setChanging(true)} onClear={() => onChange(null)} />;
  return (
    <FindBox
      rows={all}
      failed={failed}
      onOpen={() => void comingUp().then(setAll, () => setFailed(true))}
      match={(e, typed) => foldIncludes(`${e.title} ${e.venue}`, typed)}
      line={(e) => ({ key: e.id, name: e.title, more: [dayLabel(e.date), e.time, e.venue].filter(Boolean).join(" · ") })}
      onPick={(e) => {
        setChanging(false);
        onChange(e);
      }}
      onLeave={() => setChanging(false)}
      label={label}
      placeholder="Type its name, or the place"
      none="Nothing coming up by that name at a venue we have."
      start={changing}
    />
  );
}
