/**
 * Days as the admin writes them. Built by hand because a browser and the
 * server don't always agree on "Sat 2 Jan" or "Sat, 2 Jan", and React
 * complains when they differ. A plain file, so server pages can use it too.
 */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const noon = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

/** "2027-01-02" as "Sat 2 Jan". */
export function dayLabel(iso: string): string {
  const d = noon(iso);
  return Number.isNaN(d.getTime()) ? iso : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "2026-04-08" as "8 Apr", with its year once that is not this one. */
export function dateLabel(iso: string): string {
  const d = noon(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const year = d.getUTCFullYear();
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year === new Date().getUTCFullYear() ? "" : ` ${year}`}`;
}

export const todayIso = () => new Date().toISOString().slice(0, 10);
