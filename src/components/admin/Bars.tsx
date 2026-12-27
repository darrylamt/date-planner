/**
 * Counts as bars: a name, a bar and the number, the same wherever something
 * is counted. Measured against the longest, so the shape shows at a glance,
 * with the share of the whole beside the number.
 */
export interface BarRow {
  label: string;
  n: number;
  /** Tells apart two rows with the same name. */
  id?: string;
  /** For how often: this row's own whole. The bar and the number are then its share, "42% of 43". */
  of?: number;
}

const said = (n: number) => n.toLocaleString("en-GB");
/** One of 285 is not 0%. */
const percent = (x: number) => (x > 0 && x < 0.005 ? "<1%" : `${Math.round(100 * x)}%`);

export function Bars({ title, rows, of, empty = "Nothing yet." }: { title: string; rows: BarRow[]; of?: number; empty?: string }) {
  const long = (r: BarRow) => (r.of === undefined ? r.n : r.n / Math.max(1, r.of));
  const most = Math.max(0, ...rows.map(long)) || 1;
  return (
    <section className="min-w-0">
      <h2 className="adm-section-title mb-3">{title}</h2>
      {rows.some((r) => r.n) ? (
        <ul className="grid gap-2.5">
          {rows.map((r) => (
            <li key={r.id ?? r.label} className="grid grid-cols-[minmax(0,40%)_minmax(0,1fr)_5.25rem] items-center gap-3 text-[14px]">
              <span className="truncate" title={r.label}>
                {r.label}
              </span>
              <span className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--a-sunken)" }}>
                <span className="block h-full rounded-full" style={{ width: `${(100 * long(r)) / most}%`, background: "var(--a-accent)" }} />
              </span>
              <span className="whitespace-nowrap text-right tabular-nums text-mutedbrown">
                <b className="font-semibold text-ink">{r.of === undefined ? said(r.n) : percent(long(r))}</b>
                {r.of !== undefined ? ` of ${said(r.of)}` : of ? ` · ${percent(r.n / of)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-mutedbrown">{empty}</p>
      )}
    </section>
  );
}

/** So many a day, or a week, as columns. Each says when and how many under the pointer, or a finger. */
export function Columns({ title, rows }: { title: string; rows: { label: string; n: number; /** Its name under the pointer, when that needs more words. */ tip?: string }[] }) {
  if (rows.length < 2) return null;
  const most = rows.reduce((a, b) => (b.n > a.n ? b : a));
  const last = rows[rows.length - 1];
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="adm-section-title">{title}</h2>
        <span className="text-[13px] text-mutedbrown">
          Most: <b className="font-semibold tabular-nums text-ink">{said(most.n)}</b>, {most.label}
        </span>
      </div>
      <div className="adm-cols" role="img" aria-label={`${title}, ${rows[0].label} to ${last.label}. The most was ${most.n}, ${most.label}.`}>
        {rows.map((r) => (
          <span key={r.label} tabIndex={-1} data-tip={`${r.tip ?? r.label}: ${said(r.n)}`}>
            <i style={{ height: r.n ? `${Math.max(3, (100 * r.n) / most.n)}%` : 0 }} />
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12.5px] text-mutedbrown">
        <span>{rows[0].label}</span>
        <span>{last.label}</span>
      </div>
    </section>
  );
}
