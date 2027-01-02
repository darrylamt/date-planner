import type { PlanInputs } from "./types";

/*
 * What is said while a plan is built (PlanBuilding.tsx): what is being put
 * together, where, and what the server is doing about now.
 */

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** "Putting your night together". */
export function headingFor(i: PlanInputs): string {
  if (i.occasion === "business_meeting") return "Putting your meeting together";
  return minutesOf(i.startTime) < 16 * 60 ? "Putting your day together" : "Putting your night together";
}

/** Where they asked for: on its own, and inside a sentence. */
export function whereSaid(i: PlanInputs): { short: string; long: string } {
  const city = i.city || "Accra";
  if (i.near) return { short: "Near you", long: "near you" };
  if (i.surpriseMe || !i.areaNames.length) return { short: city, long: `across ${city}` };
  const [one, two] = i.areaNames;
  const both = i.areaNames.length === 2 && one.length + two.length < 20;
  return {
    short: i.areaNames.length === 1 ? one : i.areaNames.length === 2 ? `${one} and ${two}` : `${one}, ${two} and nearby`,
    long: `in ${i.areaNames.length === 1 ? one : both ? `${one} and ${two}` : `${one} and nearby`}`,
  };
}

/** "tonight", "this evening", "on Saturday evening", and a shorter way to say it. */
function whenSaid(i: PlanInputs): [string, string] {
  const h = Number(i.startTime.slice(0, 2));
  const part = h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  if (i.date === today) return part === "night" ? ["tonight", "tonight"] : [`this ${part}`, "today"];
  const day = `on ${new Date(`${i.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" })}`;
  return [`${day} ${part}`, day];
}

/** The first of these that fits on the line; the last when none does. */
export const fits = (letters: number, ...says: string[]) => says.find((s) => s.length <= letters) ?? says[says.length - 1];

/** What is being done, and how many seconds in it is usually being done. */
export type BuildStep = { at: number; say: string };

/**
 * What the server does, in the order it does it, at about the second it usually does (27 Dec 2026: the stops are chosen
 * by about ten). Each in the longest words that fit the line.
 */
export function stepsSaid(i: PlanInputs, total: number | null, letters: number): BuildStep[] {
  const where = whereSaid(i).long;
  const things = i.eventNight ? "events" : "places";
  const looking = total && total > 4 ? `Looking through ${total.toLocaleString()} ${things}` : `Looking for ${things}`;
  const checking = `Checking ${i.eventNight ? "what's on" : "who's open"}`;
  const [when, day] = whenSaid(i);
  const rides = `Working out the ${i.driving ? "drives" : "rides"}`;
  return [
    { at: 0, say: fits(letters, `${looking} ${where}`, looking) },
    { at: 3.2, say: fits(letters, `${checking} ${when}`, `${checking} ${day}`, checking) },
    { at: 6, say: i.eventNight ? "Reading times and tickets" : "Reading menus and prices" },
    ...(i.stops === 1 ? [] : [{ at: 8.6, say: fits(letters, `${rides} between them`, rides) }]),
    { at: 11.2, say: `Keeping it under GHS ${i.budget.toLocaleString()}` },
    { at: 14, say: "Checking it over" },
    { at: 17.5, say: "Writing it up" },
    { at: 30, say: fits(letters, "Still on it. This one takes longer", "Still on it") },
  ];
}

/** About how long a plan takes to come, in seconds. */
export const USUAL_SECS = 16;
