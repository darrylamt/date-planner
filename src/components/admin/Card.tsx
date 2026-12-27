/**
 * One thing to deal with: what it is about, what was said, and what can be
 * done. Reports, reviews and problems all look like this, so whoever is
 * working through them only learns it once.
 */
export function Card({ title, when, tag, alert, children, actions }: { title: React.ReactNode; when?: string; tag?: React.ReactNode; alert?: boolean; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <article className="adm-card">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-[15.5px] font-bold">{title}</h3>
        {tag ? <span className={`badge ${alert ? "b-stale" : "bg-[#f0ece6]"}`}>{tag}</span> : null}
        {when ? (
          <time suppressHydrationWarning className="ml-auto text-[13px] text-mutedbrown" dateTime={when} title={new Date(when).toLocaleString("en-GB", { timeZone: "Africa/Accra", dateStyle: "medium", timeStyle: "short" })}>
            {ago(when)}
          </time>
        ) : null}
      </header>
      {children}
      {actions ? <div className="mt-3.5 flex flex-wrap items-center gap-2">{actions}</div> : null}
    </article>
  );
}

/** "3 hours ago", in the fewest letters that say it. */
export function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days < 60 ? `${days} day${days === 1 ? "" : "s"} ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
