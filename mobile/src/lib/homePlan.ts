import { DAYTIME_START, DEFAULT_CITY, DEFAULT_START_TIME, clampParty, defaultBudgetFor, defaultInputs, defaultStopsFor, startTimeOptions } from "./planConstants";
import type { Occasion, PlanInputs } from "./types";

/*
 * What "Plan it" on Home builds (1 Jan 2027). The photo says what it is for and
 * the tags under it say the rest, so a plan is one tap away: everything they
 * have not set themselves is suggested here, in words they can see and change.
 */

/** In the order they are swiped: most asked for first. The others are behind "Something else". */
export const HOME_OCCASIONS: Occasion[] = ["date_night", "first_date", "friend_outing", "birthday", "solo_day", "family_day", "anniversary", "celebration"];

/** What they have set, which goes with them from one occasion to the next. Anything missing is ours to suggest. */
export interface Mine {
  date?: string;
  start?: string;
  people?: number;
  budget?: number;
  /** Missing is anywhere in the city. */
  where?: Pick<PlanInputs, "areaIds" | "areaNames" | "near">;
  city?: string;
}

/** An outing with friends is rarely two: four, the middle of what people ask for. Elsewhere it is two until they say. */
const USUAL_PARTY: Partial<Record<Occasion, number>> = { friend_outing: 4 };
/** The ones that are a day rather than a night. */
const BY_DAY: Occasion[] = ["solo_day", "family_day"];
/** The latest start suggested for the same day, when nobody has said when. */
const LATEST = { day: "14:00", night: "20:30" };
/** How long they need before the first stop. */
const LEAD_MINS = 45;

const pad = (n: number) => String(n).padStart(2, "0");
/** The day on the phone's own clock. */
export const dayOf = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayAfter = (now: Date, n: number) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));

/** The starts still to come on a day: all of them, unless it is today. */
export function startsOn(date: string, now: Date): string[] {
  const all = startTimeOptions();
  if (date !== dayOf(now)) return all;
  const mins = now.getHours() * 60 + now.getMinutes() + LEAD_MINS;
  const from = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
  return mins >= 24 * 60 ? [] : all.filter((t) => t >= from);
}

/** The day and the start: theirs while it is still to come, and otherwise the nearest good one. */
function when(occasion: Occasion, mine: Mine, now: Date): { date: string; startTime: string } {
  const byDay = BY_DAY.includes(occasion);
  const start = mine.start ?? (byDay ? DAYTIME_START : DEFAULT_START_TIME);
  const today = dayOf(now);
  const [soonest] = startsOn(today, now);
  if (mine.date && mine.date > today) return { date: mine.date, startTime: start };
  if (mine.date === today && soonest) return { date: today, startTime: start < soonest ? soonest : start };
  // Nobody has said: Saturday. On a Saturday that is today, for as long as enough of it is left, and then tomorrow.
  if (!mine.date && now.getDay() !== 6) return { date: dayAfter(now, 6 - now.getDay()), startTime: start };
  if (!mine.date && soonest && (start >= soonest || soonest <= LATEST[byDay ? "day" : "night"])) return { date: today, startTime: start < soonest ? soonest : start };
  return { date: dayAfter(now, 1), startTime: start };
}

/** A whole plan's answers, from an occasion and what they have set. */
export function homeInputs(occasion: Occasion, mine: Mine, now: Date = new Date()): PlanInputs {
  const partySize = clampParty(occasion, mine.people ?? USUAL_PARTY[occasion] ?? 2);
  return {
    ...defaultInputs(),
    entry: "home_photo",
    occasion,
    partySize,
    stops: defaultStopsFor(occasion),
    budget: mine.budget ?? defaultBudgetFor(occasion, partySize),
    ...(mine.budget != null ? { budgetChosen: true } : {}),
    city: mine.city ?? DEFAULT_CITY,
    ...(mine.where ?? {}),
    surpriseMe: !mine.where,
    ...when(occasion, mine, now),
  };
}

/* ── what the tags say ────────────────────────────────────────────────── */

/** "5:30 pm", "8 pm", "noon". */
export function clock(time: string): string {
  const h = Number(time.slice(0, 2));
  const m = time.slice(3, 5);
  if (h === 12 && m === "00") return "noon";
  return `${h % 12 || 12}${m === "00" ? "" : `:${m}`} ${h < 12 ? "am" : "pm"}`;
}

/** "Tonight", "Today", "Sat", "Sat 16 Jan": short, because three more stand beside it. */
export function dayWord(date: string, time: string | null, now: Date): string {
  if (date === dayOf(now)) return time && time >= "17:00" ? "Tonight" : "Today";
  const d = new Date(`${date}T12:00:00`);
  const weekday = d.toLocaleDateString("en-GB", { weekday: "short" });
  // Put together by hand: phones differ on the comma.
  return date < dayAfter(now, 7) ? weekday : `${weekday} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
}

export const whenWords = (i: Pick<PlanInputs, "date" | "startTime">, now: Date = new Date()): string => `${dayWord(i.date, i.startTime, now)}, ${clock(i.startTime)}`;

/** "Anywhere", "Anywhere in Kumasi", "Near me", "Osu", "Osu +2". */
export function whereWords(i: Pick<PlanInputs, "areaNames" | "near" | "surpriseMe" | "city">): string {
  if (i.near) return "Near me";
  const [first, ...more] = i.areaNames;
  if (i.surpriseMe || !first) return !i.city || i.city === DEFAULT_CITY ? "Anywhere" : `Anywhere in ${i.city}`;
  return more.length ? `${first} +${more.length}` : first;
}

export const moneyWords = (ghs: number): string => (ghs <= 0 ? "Free" : `GHS ${ghs.toLocaleString("en-GB")}`);
