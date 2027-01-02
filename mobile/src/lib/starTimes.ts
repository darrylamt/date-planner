/**
 * GENERATED, do not edit. Mirrored from src/lib/starTimes.ts.
 *
 * Run `npm run mirror` after changing the web copy.
 */
/*
 * When somebody who starred an event or a film is reminded of it (owner,
 * 2 Jan 2027). One file for the job that sends the reminders
 * (api/cron/starred) and for the app that says they are coming, so the app
 * never promises one that will not be sent.
 *
 * Ghana keeps GMT all year, so UTC is the clock there and nothing here is
 * turned from one time into another.
 */

/** The day and the hour it starts: "2027-01-09" and "20:00", or no hour when nobody has said one. */
export interface StartsAt {
  date: string;
  time: string | null;
}

const MIN = 60_000;
const HOUR = 60 * MIN;

/** The job runs on the hour, from eight in the morning to nine at night (vercel.json). */
export const RUNS = { from: 8, to: 21 };

const midnight = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** When it starts, or null when that is not known. */
export function startOf(at: StartsAt): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(at.time ?? "");
  return m ? midnight(at.date) + (Number(m[1]) * 60 + Number(m[2])) * MIN : null;
}

/**
 * The evening before, from six. Not when it was only starred that evening:
 * they have just been looking at it, and the one on the day is still to come.
 */
export function eveDue(at: StartsAt, starred: number, now: number): boolean {
  const six = midnight(at.date) - 6 * HOUR;
  return now >= six && now < six + 4 * HOUR && starred < six - HOUR;
}

/**
 * On the day: up to three hours before it starts, and never with less than
 * half an hour to go. Nobody is woken: the first run is at eight, so what
 * starts early only has the evening before.
 */
export function dayDue(at: StartsAt, starred: number, now: number): boolean {
  const start = startOf(at);
  if (start === null) return false;
  const left = start - now;
  // A few minutes either way, for a run that starts a little late.
  return left >= 30 * MIN && left <= 3 * HOUR + 5 * MIN && now - starred >= 55 * MIN;
}

/** Which of the two will come for something starred now. */
export function remindersFor(at: StartsAt, now: number): { eve: boolean; day: boolean } {
  const will = { eve: false, day: false };
  // Every run there will be, on the day before it and on its own.
  for (const day of [midnight(at.date) - 24 * HOUR, midnight(at.date)]) {
    for (let h = RUNS.from; h <= RUNS.to; h++) {
      const run = day + h * HOUR;
      if (run <= now) continue;
      if (eveDue(at, now, run)) will.eve = true;
      if (dayDue(at, now, run)) will.day = true;
    }
  }
  return will;
}
