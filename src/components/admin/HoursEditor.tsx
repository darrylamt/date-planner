"use client";

import { alwaysOpenPeriods, isAlwaysOpen, parsePeriods, type OpeningPeriod } from "@/lib/hours";

/**
 * Opening hours, by hand.
 *
 * These used to be fetched from Google and shown read-only, on the reasoning
 * that a hand-typed copy of somebody else's hours goes stale silently. That
 * held until the catalogue filled with places Google has no hours for at all:
 * twelve of them after the backfill, and every one unguarded, so a plan could
 * send somebody to a locked door with nothing to stop it. Read-only is only a
 * safe default while there is something to read.
 *
 * Google still wins where it has an answer. This is for the rest.
 *
 * ── one window a day ────────────────────────────────────────────────────
 * A venue that shuts for the afternoon and reopens has two periods on that
 * day, and this grid holds one. Rather than silently flatten it, a day like
 * that is left exactly as Google sent it until somebody edits that row, and
 * the note below says so. Losing a lunch break by opening a form and pressing
 * save would be the worst kind of quiet.
 */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface DayHours {
  /** Shut all day. The absence of a period, said out loud. */
  closed: boolean;
  open: string;
  close: string;
  /** Google gave this day more than one window, so the grid will not touch it. */
  split: boolean;
}

function clock(h: number, m: number): string {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Periods into a week of rows, one per day. */
export function weekFrom(raw: unknown): DayHours[] {
  const periods = parsePeriods(raw) ?? [];
  return DAYS.map((_, day) => {
    const mine = periods.filter((p) => p.open.day === day);
    if (!mine.length) return { closed: true, open: "09:00", close: "22:00", split: false };

    const first = mine[0];
    return {
      closed: false,
      open: clock(first.open.hour, first.open.minute),
      // No close means open around the clock from then, which the grid shows
      // as midnight to midnight rather than as a blank nobody can interpret.
      close: first.close ? clock(first.close.hour, first.close.minute) : "00:00",
      split: mine.length > 1,
    };
  });
}

/** Rows back into periods. */
export function periodsFrom(week: DayHours[], original: unknown): OpeningPeriod[] | null {
  const existing = parsePeriods(original) ?? [];
  const out: OpeningPeriod[] = [];

  week.forEach((d, day) => {
    // A day Google split is carried over untouched, whatever the grid shows.
    if (d.split) {
      out.push(...existing.filter((p) => p.open.day === day));
      return;
    }
    if (d.closed) return;

    const [oh, om] = d.open.split(":").map(Number);
    const [ch, cm] = d.close.split(":").map(Number);
    /*
     * A close at or before the opening time is after midnight, so it falls on
     * the next day. Saved on the same day, "Thursday 17:00 to 01:00" read as
     * closing at 01:00 the Thursday after: Beehive was open for 152 hours
     * straight, and every late lounge saved through this form was open all
     * week. Google's own periods already put the close on the next day.
     */
    const overnight = (ch || 0) * 60 + (cm || 0) <= (oh || 0) * 60 + (om || 0);
    out.push({
      open: { day, hour: oh || 0, minute: om || 0 },
      close: { day: overnight ? (day + 1) % 7 : day, hour: ch || 0, minute: cm || 0 },
    });
  });

  // No open day at all is "we know it is never open", which is a real claim
  // and a different one from null. Nothing in this form should make it by
  // accident, so an empty week reads as unknown instead.
  return out.length ? out : null;
}

export function HoursEditor({
  raw,
  onChange,
}: {
  raw: unknown;
  onChange: (periods: OpeningPeriod[] | null) => void;
}) {
  const always = isAlwaysOpen(parsePeriods(raw));
  const week = weekFrom(raw);

  const setDay = (day: number, patch: Partial<DayHours>) => {
    const next = week.map((d, i) => (i === day ? { ...d, ...patch } : d));
    onChange(periodsFrom(next, raw));
  };

  return (
    <div className="min-w-0 md:col-span-2">
      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-[14px]">
        <input type="checkbox" className="h-[17px] w-[17px]" checked={always} onChange={(e) => onChange(e.target.checked ? alwaysOpenPeriods() : null)} />
        Never closes, like a beach or a park
      </label>

      {always ? null : (
        <div className="adm-list mt-3">
          {week.map((d, day) => (
            <div key={DAYS[day]} className="adm-row !min-h-[48px] flex-wrap !py-1.5">
              <span className="w-[92px] shrink-0 text-[14px] font-semibold">{DAYS[day]}</span>
              <label className="flex cursor-pointer items-center gap-2 text-[14px] text-mutedbrown">
                <input type="checkbox" className="h-[16px] w-[16px]" checked={d.closed} disabled={d.split} onChange={(e) => setDay(day, { closed: e.target.checked })} />
                Closed
              </label>
              {d.closed ? null : (
                <span className="flex min-w-0 max-w-full items-center gap-2">
                  <input type="time" className="inp !h-[34px] w-[132px] min-w-0" aria-label={`${DAYS[day]}, opens`} value={d.open} disabled={d.split} onChange={(e) => setDay(day, { open: e.target.value })} />
                  <span className="text-[13px] text-mutedbrown">to</span>
                  <input type="time" className="inp !h-[34px] w-[132px] min-w-0" aria-label={`${DAYS[day]}, closes`} value={d.close} disabled={d.split} onChange={(e) => setDay(day, { close: e.target.value })} />
                </span>
              )}
              {/* This grid holds one window a day, and flattening two would quietly lose the break. */}
              {d.split ? <span className="text-[12.5px] text-mutedbrown">Closes for a while in the day, as Google has it</span> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
