"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { VenuePicker } from "./VenuePicker";
import { EVENT_PLAN_REASONS, type EventPlanReason } from "@/lib/eventPlanStatus";

export type UnplannedRow = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, or null when no time is on file. */
  time: string | null;
  venueId: string | null;
  venueName: string | null;
  area: string | null;
  cost: number | null;
  reason: EventPlanReason;
  repeating: boolean;
  activity: boolean;
  /** Plans made for its day that included it (plan_demand), the team's left out. */
  plans: number;
  image: string | null;
  link: string | null;
  organiser: string | null;
};

type Tab = "fix" | "unused" | "used";
type RowState = { price?: string; venue?: string; busy?: "price" | "free" | "venue"; error?: string; done?: string };

const TABS: { key: Tab; label: string; empty: string }[] = [
  { key: "fix", label: "Needs a fix", empty: "Nothing to fix: every event this month can go into plans." },
  { key: "unused", label: "In no plan yet", empty: "Every event that can go into plans has been in one." },
  { key: "used", label: "In plans", empty: "No plan has included an event this month yet." },
];

const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
const dayMonth = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The same event on its other dates: one title at one venue, or one title with no venue. */
const sameEvent = (a: UnplannedRow, b: UnplannedRow) =>
  a.title.trim().toLowerCase() === b.title.trim().toLowerCase() && a.venueId === b.venueId;

/*
 * Events without plans, as cards: when, what and where, why no plan can
 * have it, and the fix on the card itself. A fix is saved for every date of
 * the same event at once, since a festival or a weekly night is one row a
 * day and fixing them one by one was the slow part of Admin → Events.
 */
export function EventsWithoutPlans({
  rows,
  venues,
  areaNames,
}: {
  rows: UnplannedRow[];
  venues: { id: string; name: string; area_id: string }[];
  areaNames: Record<string, string>;
}) {
  const router = useRouter();
  const supabase = createClient();
  const groups: Record<Tab, UnplannedRow[]> = {
    fix: rows.filter((r) => r.reason !== "ok"),
    unused: rows.filter((r) => r.reason === "ok" && r.plans === 0),
    used: rows.filter((r) => r.reason === "ok" && r.plans > 0).sort((a, b) => b.plans - a.plans || a.date.localeCompare(b.date)),
  };
  const [tab, setTab] = useState<Tab>(groups.fix.length ? "fix" : "unused");
  const [state, setState] = useState<Record<string, RowState>>({});
  const set = (id: string, patch: Partial<RowState>) => setState((s) => ({ ...s, [id]: { ...s[id], ...patch } }));

  const blocking = groups.fix.filter((r) => EVENT_PLAN_REASONS[r.reason].blocks).length;

  async function savePrice(r: UnplannedRow, free: boolean) {
    const typed = (state[r.id]?.price ?? "").trim();
    const price = free ? 0 : Number(typed);
    if (!free && (!typed || !Number.isFinite(price) || price <= 0)) return set(r.id, { error: "Type the ticket price per person, or press Free entry." });
    const ids = rows.filter((x) => sameEvent(x, r) && x.cost == null).map((x) => x.id);
    set(r.id, { busy: free ? "free" : "price", error: undefined });
    const { error } = await supabase.from("events").update({ cost_ghs: price }).in("id", ids.length ? ids : [r.id]);
    if (error) return set(r.id, { busy: undefined, error: error.message });
    set(r.id, {
      busy: undefined,
      done: `${free ? "Free entry" : `GHS ${price} a person`} saved${ids.length > 1 ? ` on all ${ids.length} dates` : ""}: plans can include it now.`,
    });
    router.refresh();
  }

  async function saveVenue(r: UnplannedRow) {
    const id = state[r.id]?.venue;
    const venue = venues.find((v) => v.id === id);
    if (!venue) return set(r.id, { error: "Choose the venue first." });
    const ids = rows.filter((x) => sameEvent(x, r)).map((x) => x.id);
    set(r.id, { busy: "venue", error: undefined });
    // The venue's area too, as the events editor does: an event is placed by its venue.
    const { error } = await supabase.from("events").update({ venue_id: venue.id, area_id: venue.area_id }).in("id", ids.length ? ids : [r.id]);
    if (error) return set(r.id, { busy: undefined, error: error.message });
    set(r.id, { busy: undefined, done: `Moved to ${venue.name}${ids.length > 1 ? ` on all ${ids.length} dates` : ""}.` });
    router.refresh();
  }

  const shown = groups[tab];

  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            // Not bg-ink: in the admin palette ink is a pale pink, kept for text only.
            className={`rounded-full border px-4 py-1.5 text-[14px] font-semibold ${
              tab === t.key ? "border-flame bg-flame text-white" : "border-line bg-white text-cocoa hover:border-cocoa"
            }`}
          >
            {t.label} <span className={tab === t.key ? "text-white/80" : "text-mutedbrown"}>{groups[t.key].length}</span>
          </button>
        ))}
      </div>
      {tab === "fix" && groups.fix.length ? (
        <p className="mt-3 text-[13px] text-mutedbrown">
          {blocking} can&apos;t go into any plan until they&apos;re fixed
          {groups.fix.length > blocking ? `; ${groups.fix.length - blocking} more can, but a night of events leaves them out` : ""}.
        </p>
      ) : null}

      {!shown.length ? <p className="mt-6 text-mutedbrown">{TABS.find((t) => t.key === tab)!.empty}</p> : null}

      <div className="mt-4 grid gap-3">
        {shown.map((r) => {
          const s = state[r.id] ?? {};
          const why = EVENT_PLAN_REASONS[r.reason];
          const dates = rows.filter((x) => sameEvent(x, r)).length;
          const needsPrice = r.reason === "no_price" || r.reason === "no_ticket";
          const needsVenue = r.reason === "no_venue" || r.reason === "venue_closed" || r.reason === "venue_stay";
          return (
            <div key={r.id} className="flex gap-4 rounded-card border border-line bg-white p-4">
              <div className="w-[64px] shrink-0 text-center">
                <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-mutedbrown">{weekday(r.date)}</div>
                <div className="font-display text-[20px] font-bold leading-tight text-ink">{dayMonth(r.date)}</div>
                <div className="text-[13px] text-cocoa">{r.time ?? "no time"}</div>
              </div>
              {r.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.image} alt="" className="hidden h-[84px] w-[66px] shrink-0 rounded-lg object-cover sm:block" loading="lazy" />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold leading-snug text-ink">
                      {r.link ? (
                        <a href={r.link} target="_blank" rel="noreferrer" className="hover:underline">
                          {r.title}
                        </a>
                      ) : (
                        r.title
                      )}
                    </div>
                    <div className="text-[13.5px] text-cocoa">
                      {r.venueName ? (
                        <a href={`/admin/venues/${r.venueId}`} className="hover:underline">
                          {r.venueName}
                        </a>
                      ) : (
                        <span className="text-mutedbrown">No venue</span>
                      )}
                      {r.area ? ` · ${r.area}` : ""}
                      {r.organiser ? ` · by ${r.organiser}` : ""}
                      {r.cost != null ? ` · ${r.cost === 0 ? "free entry" : `GHS ${r.cost}`}` : ""}
                      {r.activity ? " · activity" : ""}
                      {r.repeating ? " · repeats" : ""}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                      r.reason === "ok"
                        ? r.plans
                          ? "bg-[#e6f4f1] text-[#0f766e]"
                          : "bg-[#f1efec] text-[#45403f]"
                        : why.blocks
                          ? "bg-[#fde8ef] text-[#c92c58]"
                          : "bg-[#fff3dc] text-[#9a5b00]"
                    }`}
                  >
                    {r.reason === "ok" ? (r.plans ? `In ${r.plans} plan${r.plans === 1 ? "" : "s"}` : "In no plan yet") : why.label}
                  </span>
                </div>

                {r.reason !== "ok" ? <p className="mt-1 text-[13px] text-mutedbrown">{why.detail}</p> : null}
                {r.reason === "ok" && !r.plans ? (
                  <p className="mt-1 text-[13px] text-mutedbrown">
                    It can go into plans: none made for {dayMonth(r.date)} has included it
                    {r.activity ? ". Activities lose to one-off nights in event choice" : ""}.
                  </p>
                ) : null}

                {s.done ? (
                  <div className="mt-2 text-[14px] font-semibold text-[#0f766e]">{s.done}</div>
                ) : needsPrice || needsVenue ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {needsPrice ? (
                      <>
                        <input
                          className="inp h-[40px] w-[150px]"
                          inputMode="decimal"
                          placeholder="Ticket, GHS each"
                          value={s.price ?? ""}
                          onChange={(e) => set(r.id, { price: e.target.value.replace(/[^0-9.]/g, ""), error: undefined })}
                          onKeyDown={(e) => e.key === "Enter" && void savePrice(r, false)}
                        />
                        <button type="button" className="btn btnsm" disabled={Boolean(s.busy)} onClick={() => void savePrice(r, false)}>
                          {s.busy === "price" ? "Saving…" : dates > 1 ? `Save price (${dates} dates)` : "Save price"}
                        </button>
                        <button type="button" className="btn2 btnsm" disabled={Boolean(s.busy)} onClick={() => void savePrice(r, true)}>
                          {s.busy === "free" ? "Saving…" : "Free entry"}
                        </button>
                      </>
                    ) : null}
                    {needsVenue ? (
                      <>
                        <div className="min-w-[260px] flex-1">
                          <VenuePicker
                            venues={venues}
                            areaName={(id) => areaNames[id]}
                            value={s.venue ?? ""}
                            onChange={(id) => set(r.id, { venue: id, error: undefined })}
                            placeholder="Which venue is it at?"
                            emptyText="No venue matches. Add it in Venues first."
                          />
                        </div>
                        <button type="button" className="btn btnsm" disabled={Boolean(s.busy) || !s.venue} onClick={() => void saveVenue(r)}>
                          {s.busy === "venue" ? "Saving…" : dates > 1 ? `Save venue (${dates} dates)` : "Save venue"}
                        </button>
                      </>
                    ) : null}
                    {s.error ? <span className="basis-full text-[13px] text-flame">{s.error}</span> : null}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
