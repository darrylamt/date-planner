import Link from "next/link";
import { adminDataClient } from "@/lib/adminAuth";
import { durobotStats } from "@/lib/durobotStats";

export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90];
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Accra", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const TOOL_LABEL: Record<string, string> = {
  search_venues: "Searched places",
  search_events: "Searched events",
  search_menu_items: "Searched dishes",
  get_venue: "Opened a place",
  build_plan: "Built a plan",
  estimate_budget: "Estimated a budget",
  ghana_guide: "Ghana guide",
  search_films: "Films",
  check_opening_hours: "Checked opening hours",
  list_past_outings: "Looked at past plans",
  request_reservation: "Asked for a table",
};

/*
 * Durobot: how much it is used, by whom, what people ask and what it could
 * not answer (owner, 6 Dec 2026). Admins only: these are people's own words.
 */
export default async function AdminDurobotPage({ searchParams }: { searchParams: { days?: string } }) {
  const db = await adminDataClient();
  const days = RANGES.includes(Number(searchParams.days)) ? Number(searchParams.days) : 30;
  const s = await durobotStats(db, days);
  const max = Math.max(1, ...s.perDay.map(([, n]) => n));

  return (
    <div className="max-w-[920px]">
      <h1 className="font-display text-[24px] font-bold">Durobot</h1>
      <p className="mt-1 text-[14px] text-mutedbrown">What people ask Durobot, how often, and what it couldn&apos;t find.</p>
      <div className="mt-3 flex gap-2">
        {RANGES.map((d) => (
          <Link key={d} href={`/admin/durobot?days=${d}`} className={`chip ${d === days ? "chip-on" : ""}`}>
            Last {d} days
          </Link>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3">
        {[
          ["Questions asked", s.questionCount],
          ["Conversations", s.conversationCount],
          ["People", s.peopleCount],
        ].map(([label, n]) => (
          <div key={label as string} className="rounded-card border border-line p-4">
            <div className="text-[28px] font-bold">{n}</div>
            <div className="text-[13px] text-mutedbrown">{label}</div>
          </div>
        ))}
      </div>

      {s.perDay.length ? (
        <section className="mt-6">
          <h2 className="text-[17px] font-bold">Questions per day</h2>
          <div className="mt-2 flex h-[90px] items-end gap-[3px]">
            {s.perDay.map(([d, n]) => (
              <div key={d} title={`${d}: ${n}`} className="flex-1 rounded-t bg-flame/80" style={{ height: `${Math.max(4, (n / max) * 100)}%` }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[12px] text-mutedbrown">
            <span>{s.perDay[0][0]}</span>
            <span>{s.perDay[s.perDay.length - 1][0]}</span>
          </div>
        </section>
      ) : null}

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section>
          <h2 className="text-[17px] font-bold">What it reached for</h2>
          <ul className="mt-2 grid gap-1 text-[14px]">
            {s.tools.length ? (
              s.tools.map(([t, n]) => (
                <li key={t} className="flex justify-between border-b border-line py-1">
                  <span>{TOOL_LABEL[t] ?? t}</span>
                  <b>{n}</b>
                </li>
              ))
            ) : (
              <li className="text-mutedbrown">Nothing yet.</li>
            )}
          </ul>
        </section>
        <section>
          <h2 className="text-[17px] font-bold">Who asks most</h2>
          <ul className="mt-2 grid gap-1 text-[14px]">
            {s.topPeople.length ? (
              s.topPeople.map((p) => (
                <li key={p.who} className="flex justify-between gap-3 border-b border-line py-1">
                  <span className="truncate">{p.who}</span>
                  <b>{p.n}</b>
                </li>
              ))
            ) : (
              <li className="text-mutedbrown">Nobody signed in yet.</li>
            )}
          </ul>
        </section>
      </div>

      <section className="mt-8">
        <h2 className="text-[17px] font-bold">Couldn&apos;t find</h2>
        <p className="text-[13px] text-mutedbrown">Searches Durobot made that came back empty: gaps in the catalogue, or a spelling it missed.</p>
        <ul className="mt-2 grid gap-1 text-[14px]">
          {s.misses.length ? (
            s.misses.map((m, i) => (
              <li key={i} className="flex justify-between gap-3 border-b border-line py-1">
                <span>
                  <span className="text-mutedbrown">{m.kind}:</span> {m.query}
                  {m.area ? <span className="text-mutedbrown"> in {m.area}</span> : null}
                </span>
                <span className="shrink-0 text-[12px] text-mutedbrown">{when(m.created_at)}</span>
              </li>
            ))
          ) : (
            <li className="text-mutedbrown">Nothing missed in this period.</li>
          )}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-[17px] font-bold">What people asked</h2>
        <p className="text-[13px] text-mutedbrown">Newest first. Open one to read the whole conversation.</p>
        <ul className="mt-2 grid gap-2">
          {s.questions.length ? (
            s.questions.map((q, i) => (
              <li key={i} className="rounded-lg border border-line p-3">
                <Link href={`/admin/durobot/${q.conversationId}`} className="block hover:opacity-80">
                  <div className="text-[15px]">&ldquo;{q.text.length > 280 ? `${q.text.slice(0, 280)}…` : q.text}&rdquo;</div>
                  <div className="mt-1 text-[12px] text-mutedbrown">
                    {q.who} · {when(q.at)}
                  </div>
                </Link>
              </li>
            ))
          ) : (
            <li className="text-mutedbrown">No questions in this period.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
