import { BUDGET_MAX, freeToVisit } from "./budget";
import { closedAllDay, isOpenThroughout, parsePeriods, saidTime, weekdayOf } from "./hours";
import type { Candidates } from "./matching";
import { wellnessAllowed } from "./planConstants";
import { planItinerary } from "./planner";
import type { GenerateResponse, PlanInputs, Venue } from "./types";

/*
 * "Plan around it" on a place's page (owner, 1 Jan 2027), when the place and
 * the answers do not meet.
 *
 * The place is why there is a plan at all, so it is never swapped for another
 * and never dropped without a word. Shut at the time they gave, the outing
 * moves to the nearest start it is open for and says so. Shut all day, or with
 * no price we hold, the answer names the reason and offers the next day it is
 * open, or the outing without it.
 */

type NoMatch = Extract<GenerateResponse, { status: "no_match" }>;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};
const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/** Half an hour at a time, the nearest first, and later before earlier: a bar that opens at nine at night is reached from ten in the morning too. */
const SHIFTS = Array.from({ length: 34 }, (_, i) => (i + 1) * 30).flatMap((m) => [m, -m]);
const DAWN = 6 * 60;
const LAST_START = 23 * 60;

/** The first minute a plan for that day could still start: half an hour from now today, any time on another day. Accra keeps GMT all year. */
function earliest(date: string, now: Date): number {
  return date === now.toISOString().slice(0, 10) ? Math.max(DAWN, now.getUTCHours() * 60 + now.getUTCMinutes() + 30) : DAWN;
}

/**
 * The start nearest theirs at which an outing can be built round the place,
 * with money no object: what it costs is a question of its own, and has its
 * own answers. Null when there is none that day.
 */
export function startThatWorks(inputs: PlanInputs, candidates: Candidates, now: Date = new Date()): string | null {
  const free: PlanInputs = { ...inputs, budget: BUDGET_MAX };
  if (planItinerary(free, candidates)) return inputs.startTime;
  const asked = minutesOf(inputs.startTime);
  const from = earliest(inputs.date, now);
  for (const shift of SHIFTS) {
    const at = asked + shift;
    if (at < from || at > LAST_START) continue;
    if (planItinerary({ ...free, startTime: hhmm(at) }, candidates)) return hhmm(at);
  }
  return null;
}

/**
 * Why it starts when it does: "Alley Bar opens at 5 PM on Fridays, so this
 * starts at 5 PM." The hours are only the reason when they are: a place that
 * sells lunch until three and keeps its doors open until nine was moved to
 * the afternoon because "it closes at 9 PM".
 */
export function movedNote(place: Venue, inputs: PlanInputs, startTime: string): string {
  const weekday = weekdayOf(inputs.date);
  const asked = minutesOf(inputs.startTime);
  const to = `so this starts at ${saidTime(minutesOf(startTime))}.`;
  const periods = parsePeriods(place.opening_periods);
  const today = weekday === null ? [] : (periods ?? []).filter((p) => p.open.day === weekday && p.close);
  const day = weekday === null ? "" : ` on ${WEEKDAYS[weekday]}s`;
  if (weekday !== null && isOpenThroughout(periods, weekday, asked, 90) !== false) {
    return `We have nothing for ${place.name} at ${saidTime(asked)}${day}, ${to}`;
  }
  if (minutesOf(startTime) > asked) {
    const opens = today.map((p) => p.open.hour * 60 + p.open.minute).filter((m) => m > asked).sort((a, b) => a - b)[0];
    if (opens != null) return `${place.name} opens at ${saidTime(opens)}${day}, ${to}`;
  } else {
    const shuts = today
      .map((p) => p.close!.hour * 60 + p.close!.minute + (p.close!.day === p.open.day ? 0 : 1440))
      .sort((a, b) => b - a)[0];
    if (shuts != null) return `${place.name} closes at ${saidTime(shuts)}${day}, ${to}`;
  }
  return `${place.name} is not open for a ${saidTime(asked)} start${day}, ${to}`;
}

/**
 * The next day an outing can be made round it, within the week after theirs:
 * at their hour, or at one of a few through the day. Asked of the planner and
 * not read off its hours, because being open is not enough: a golf club sells
 * a guest's round on Sundays alone, and "try Wednesday" after "try Tuesday"
 * is six taps of the same answer.
 */
function nextDay(inputs: PlanInputs, candidates: Candidates): { date: string; label: string } | null {
  // What is on that night stays with that night.
  const ordinary: Candidates = { ...candidates, events: [] };
  for (let n = 1; n <= 7; n++) {
    const d = new Date(`${inputs.date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    const date = d.toISOString().slice(0, 10);
    const weekday = weekdayOf(date);
    if (weekday === null) continue;
    const works = [inputs.startTime, "11:00", "14:00", "17:00", "19:00"].some((startTime) => planItinerary({ ...inputs, date, startTime, budget: BUDGET_MAX }, ordinary));
    if (works) return { date, label: `${WEEKDAYS[weekday]} ${d.getUTCDate()} ${d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}` };
  }
  return null;
}

const without: NoMatch["suggestions"][number] = { label: "Plan without it", action: "clear_venue" };
const its = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/**
 * Whether there is anything round the place to make an outing of. Nobody
 * chose a distance, so the route looks further out until there is, up to
 * what is still a ride: a spa in North Legon has one place within two
 * kilometres, and Kakum's canopy walk has nothing within fifteen.
 */
export const ROUND_IT_KM = [8, 15];
export const enoughRound = (place: Venue, candidates: Candidates): boolean => candidates.venues.filter((v) => v.id !== place.id).length >= 6;

/** Too little round it at any distance worth the ride. */
export const nothingRound = (place: Venue): NoMatch => ({
  status: "no_match",
  headline: `There isn't enough near ${place.name} yet to build an outing.`,
  message: "Its page has the way there.",
  suggestions: [without],
});

/** No start that day works: shut for the day, or shut for what is left of today. */
export function shutThatDay(place: Venue, inputs: PlanInputs, candidates: Candidates, now: Date = new Date()): NoMatch {
  const weekday = weekdayOf(inputs.date);
  const closed = weekday !== null && closedAllDay(parsePeriods(place.opening_periods), weekday);
  const today = inputs.date === now.toISOString().slice(0, 10);
  const next = nextDay(inputs, candidates);
  return {
    status: "no_match",
    headline: closed ? `${place.name} is closed on ${WEEKDAYS[weekday!]}s.` : today ? `It's too late for ${place.name} today.` : `${place.name} doesn't fit an outing that day.`,
    message: next ? "Another day and it's in." : "Try another day, or plan without it.",
    suggestions: [...(next ? [{ label: `Plan it for ${next.label}`, action: "set_date" as const, date: next.date }] : []), without],
  };
}

/** It did not reach the shortlist at all: gone, not for a party like this, or nothing on file says what it costs. */
export function notPlannable(place: Pick<Venue, "name" | "type" | "min_party_size" | "max_party_size" | "price_band" | "is_free"> | null, inputs: PlanInputs, canEstimate: boolean): NoMatch {
  const answer = (headline: string, message: string, first: NoMatch["suggestions"] = []): NoMatch => ({ status: "no_match", headline, message, suggestions: [...first, without] });
  if (!place) return answer("That place isn't on Duro! any more.", "It may have closed, or been taken down.");
  if (place.type === "wellness" && !wellnessAllowed(inputs)) return answer("We only plan a spa for one or two people.", `${place.name} can take a bigger group: call them and ask.`);
  const min = Number(place.min_party_size ?? 1);
  const max = place.max_party_size == null ? Infinity : Number(place.max_party_size);
  if (inputs.partySize < min) return answer(`${place.name} needs at least ${min} people.`, `You have ${inputs.partySize}.`);
  if (inputs.partySize > max) return answer(`${place.name} takes groups of up to ${max}.`, `There are ${inputs.partySize} of you.`);
  if (!freeToVisit(place as Venue))
    return answer(
      `We don't have ${its(place.name)} prices yet.`,
      "So we can't fit it to a budget. Its page has the way there.",
      canEstimate && inputs.estimates !== true ? [{ label: "Plan it at our estimate", action: "include_estimates" }] : []
    );
  return answer(`${place.name} can't go in a plan that day.`, "It may be closed to your group then.");
}
