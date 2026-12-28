const DAY = 86_400_000;

/**
 * How long until a plan starts, in words: "12 days to go", "Tomorrow",
 * "Today, in 3 hours", "In 25 minutes", "Happening now". Null once it is over.
 * Accra keeps GMT all year, so its days are UTC's.
 */
export function toGo(now: number, startsAt: number, endsAt: number): string | null {
  if (now >= endsAt) return null;
  if (now >= startsAt) return "Happening now";
  const mins = Math.ceil((startsAt - now) / 60_000);
  if (mins < 60) return mins === 1 ? "In a minute" : `In ${mins} minutes`;
  const days = Math.floor(startsAt / DAY) - Math.floor(now / DAY);
  if (days > 1) return `${days} days to go`;
  if (days === 1) return "Tomorrow";
  const hours = Math.round(mins / 60);
  return `Today, in ${hours} hour${hours === 1 ? "" : "s"}`;
}
