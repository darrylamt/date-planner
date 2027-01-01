import type { FlyerFormat, FlyerRow, FlyerSection } from "./flyer";

/*
 * A lineup's words: the dates as a flyer shows them, the range in its pill,
 * and the caption. Pure, so the server's ready-made lineups (socialPosts.ts)
 * and the Flyer maker's own picks (in the browser) read the same.
 */

/** The dates a schedule flyer holds before its ribbons get too thin to read; lineups are cut to this. */
export const SCHEDULE_ROWS: Record<FlyerFormat, number> = { post: 7, story: 10, square: 5 };

export const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
/** "19 Dec". */
export const shortDate = (iso: string) => at(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const addDays = (iso: string, n: number) => new Date(at(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
/** 0 for Sunday. */
export const weekday = (iso: string) => at(iso).getUTCDay();
export const monthOf = (iso: string) => at(iso).getUTCMonth();

export interface LineupItem {
  title: string;
  first: string;
  last: string;
  where: string | null;
  price: string | null;
  eventId: string;
}

/** First date first, as a lineup reads. */
export const inDateOrder = (items: LineupItem[]) => [...items].sort((a, b) => a.first.localeCompare(b.first) || a.title.localeCompare(b.title));

/** "26–27 Dec" and "Sat–Sun" for a run of days; "20 Nov" and "Fri" for one. */
export function datesOf(first: string, last: string): { date: string; day: string } {
  if (first === last) return { date: shortDate(first), day: DAY[weekday(first)] };
  const a = at(first);
  const b = at(last);
  const date = a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}–${shortDate(last)}` : `${shortDate(first)}–${shortDate(last)}`;
  return { date, day: `${DAY[a.getUTCDay()]}–${DAY[b.getUTCDay()]}` };
}

export function lineupSections(items: LineupItem[]): FlyerSection[] {
  const sections: FlyerSection[] = [];
  for (const it of items) {
    const heading = MONTH[monthOf(it.first)];
    let s = sections.find((x) => x.heading === heading);
    if (!s) sections.push((s = { heading, rows: [] }));
    const { date, day } = datesOf(it.first, it.last);
    s.rows.push({ date, title: it.title, day, sub: [it.where, it.price].filter(Boolean).join(" · ") || undefined });
  }
  // One month needs no heading.
  if (sections.length === 1) sections[0].heading = undefined;
  return sections;
}

/** "Nov – Dec 2026", "December 2026". */
export function rangeLabel(from: string, to: string): string {
  const a = at(from);
  const b = at(to);
  if (a.getUTCMonth() === b.getUTCMonth()) return `${MONTH[a.getUTCMonth()]} ${a.getUTCFullYear()}`;
  return `${MONTH[a.getUTCMonth()].slice(0, 3)} – ${MONTH[b.getUTCMonth()].slice(0, 3)} ${b.getUTCFullYear()}`;
}

/** December's own tag goes only on a lineup with a December night in it: until 1 Jan 2027 it was on every one. */
const closing = (december: boolean) => [
  "",
  "Plan the whole night around any of these, with real menu prices and the ride there: link in bio.",
  "",
  `#Accra #ThingsToDoInAccra #AccraNightlife ${december ? "#DettyDecember " : ""}#Ghana #DuroPlans`,
];
export function lineupCaption(title: string, from: string, to: string, items: LineupItem[]): string {
  return [`${title} ${rangeLabel(from, to)}.`, "", ...items.map((i) => `${datesOf(i.first, i.last).date}: ${i.title}${i.where ? `, ${i.where}` : ""}`), ...closing(items.some((i) => [i.first, i.last].some((d) => monthOf(d) === 11)))].join("\n");
}

/**
 * The same for a lineup as it stands in the Flyer maker, read off its lines,
 * so one that was added, changed or taken off is so in the words too. The
 * prices stay on the picture.
 */
export function captionOfLines(title: string, eyebrow: string, rows: FlyerRow[]): string {
  const where = (sub = "") => sub.split(" · ").filter((s) => s.trim() && !/GH[S₵]|^Free\b/.test(s)).join(", ");
  const name = title.trim().replace(/\.$/, "");
  const over = eyebrow.trim();
  const first = name.split(" ")[0];
  // "December in Accra" with "December 2026" over it is said once: "December 2026 in Accra".
  const heading = !over ? name : MONTH.includes(first) && over.startsWith(first) ? over + name.slice(first.length) : `${name}, ${over}`;
  return [`${heading}.`, "", ...rows.map((r) => [r.date.trim() ? `${r.date.trim()}: ` : "", r.title.trim(), where(r.sub) ? `, ${where(r.sub)}` : ""].join("")), ...closing(/\bDec/i.test([name, over, ...rows.map((r) => r.date)].join(" ")))].join("\n");
}
