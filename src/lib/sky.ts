/**
 * The sky at an hour, for the website (owner, 28 Dec 2026: "redesign and
 * rebuild the public pages, all of them").
 *
 * What Duro! plans is hours, so on the site a stop wears the sky of its own
 * hour: pale in the morning, coral at half past six, rose at half past eight,
 * night at ten. The sun sets in Accra at about six all year round, so one
 * table of hours does for every date. The colours themselves are in
 * components/site/site.css (.s-sky-…), in Daylight and in Night.
 */
export type Sky = "dawn" | "morning" | "midday" | "afternoon" | "sunset" | "evening" | "night";

/** Minutes past midnight, from "18:30", "18:30:00", "6:30 PM" or "9 AM"; null when it is none of those. */
export function minutesOf(time: string | null | undefined): number | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm)?/i.exec(time ?? "");
  if (!m) return null;
  let h = Number(m[1]);
  const half = m[3]?.toLowerCase();
  if (half === "pm" && h < 12) h += 12;
  if (half === "am" && h === 12) h = 0;
  const at = h * 60 + Number(m[2] ?? 0);
  return at >= 0 && at < 1440 ? at : null;
}

export function skyAt(time: string | null | undefined): Sky {
  const at = minutesOf(time);
  if (at == null) return "evening";
  if (at < 5 * 60) return "night";
  if (at < 7 * 60) return "dawn";
  if (at < 11 * 60) return "morning";
  if (at < 14 * 60 + 30) return "midday";
  if (at < 17 * 60 + 15) return "afternoon";
  if (at < 19 * 60 + 15) return "sunset";
  if (at < 21 * 60 + 30) return "evening";
  return "night";
}

/** "18:30" -> { at: "6:30", half: "PM" }, for a clock set in two sizes. */
export function clock(time: string): { at: string; half: "AM" | "PM" } {
  const mins = minutesOf(time) ?? 0;
  const h = Math.floor(mins / 60);
  return { at: `${h % 12 || 12}:${String(mins % 60).padStart(2, "0")}`, half: h < 12 ? "AM" : "PM" };
}
