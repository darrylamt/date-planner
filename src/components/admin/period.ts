/**
 * The window an admin page's numbers cover: 7, 30 or 90 days, or all time,
 * as ?period= so a link or a refresh keeps it. A plain file: the pages that
 * read it are drawn on the server.
 */
export const PERIODS = [
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "all", label: "All time", days: null },
] as const;

export type Period = (typeof PERIODS)[number];
export type PeriodKey = Period["key"];

/** The window asked for, or `fallback`: when it starts, and when the one before it did. */
export function periodFrom(raw: string | undefined, fallback: PeriodKey = "7"): Period & { since: string | null; before: string | null; heading: string } {
  const p = PERIODS.find((x) => x.key === raw) ?? PERIODS.find((x) => x.key === fallback)!;
  const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
  return {
    ...p,
    since: p.days ? ago(p.days) : null,
    before: p.days ? ago(p.days * 2) : null,
    heading: p.days ? `Last ${p.days} days` : "All time",
  };
}

/** How far a number moved since the window before, or nothing when there was no window before. */
export const moved = (now: number | null, before: number | null) => (now === null || before === null ? null : now - before);

/** `n` out of `of`, as a whole percentage: nothing out of nothing has none. */
export const share = (n: number | null, of: number | null) => (n !== null && of ? Math.round((100 * n) / of) : null);
