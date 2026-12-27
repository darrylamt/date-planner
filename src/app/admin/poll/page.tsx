import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { NAME_OPTIONS, cleanName, nameKey } from "@/lib/namePoll";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { PollHideButton } from "@/components/admin/PollHideButton";
import { dateLabel } from "@/components/admin/dates";
import { Bar, Empty, NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

interface Vote {
  created_at: string;
  choice: string;
  other_name: string | null;
  suggestion: string | null;
}

/** The name poll: the count, the names people typed, and what they want from the app. */
export default async function AdminPollPage() {
  const db = await adminDataClient();
  const [votes, hiddenRows] = await Promise.all([
    fetchAllRows<Vote>((a, b) => db.from("name_poll_votes").select("created_at, choice, other_name, suggestion").order("created_at", { ascending: false }).range(a, b)).catch(() => null),
    db.from("name_poll_hidden").select("name_key"),
  ]);
  if (!votes) return <NeedsMigration file="0066_name_poll.sql" />;
  const hidden = new Set((hiddenRows.data ?? []).map((h: { name_key: string }) => h.name_key));
  // The table for hidden names is not in the live database (27 Dec 2026), so Hide could only fail there.
  const canHide = !hiddenRows.error;

  const byChoice = NAME_OPTIONS.map((o) => ({ ...o, n: votes.filter((v) => v.choice === o.id).length })).sort((a, b) => b.n - a.n);
  const typed = new Map<string, { key: string; name: string; n: number }>();
  for (const v of votes) {
    if (v.choice !== "Other" || !v.other_name) continue;
    const key = nameKey(v.other_name);
    const cur = typed.get(key) ?? { key, name: cleanName(v.other_name), n: 0 };
    cur.n++;
    typed.set(key, cur);
  }
  const wishes = votes.filter((v) => v.suggestion?.trim());

  return (
    <>
      <Bar
        end={
          <a href="/name" target="_blank" rel="noopener" className="btn2 btnsm">
            Open the poll <AdminIcon name="external" size={14} />
          </a>
        }
      >
        <span className="text-[14px] text-mutedbrown">
          {votes.length} votes{votes.length ? `, the last on ${dateLabel(votes[0].created_at)}` : ""}
        </span>
      </Bar>
      <div className="grid grid-cols-1 gap-x-8 gap-y-7 lg:grid-cols-2">
        <section>
          <h2 className="adm-section-title mb-3">Votes</h2>
          <ul className="grid gap-3">
            {byChoice.map((o) => {
              const share = votes.length ? Math.round((100 * o.n) / votes.length) : 0;
              return (
                <li key={o.id} className="grid grid-cols-[96px_minmax(0,1fr)_64px] items-center gap-3 text-[14px]">
                  <span className="truncate font-semibold">{o.id}</span>
                  <span className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--a-sunken)" }}>
                    <span className="block h-full rounded-full" style={{ width: `${share}%`, background: "var(--a-accent)" }} />
                  </span>
                  <span className="text-right tabular-nums text-mutedbrown">
                    {o.n} · {share}%
                  </span>
                </li>
              );
            })}
          </ul>
          <h2 className="adm-section-title mb-3 mt-7">Names people typed</h2>
          {typed.size ? (
            <div className="adm-list">
              {[...typed.values()]
                .sort((a, b) => b.n - a.n)
                .map((o) => (
                  <div key={o.key} className="adm-row !min-h-[44px] !py-1.5">
                    <span className={`min-w-0 flex-1 truncate ${hidden.has(o.key) ? "text-mutedbrown line-through" : "font-semibold"}`}>{o.name}</span>
                    <span className="text-[13.5px] tabular-nums text-mutedbrown">{o.n}</span>
                    {canHide ? <PollHideButton name={o.name} hidden={hidden.has(o.key)} /> : null}
                  </div>
                ))}
            </div>
          ) : (
            <Empty icon="list">None yet.</Empty>
          )}
        </section>
        <section>
          <h2 className="adm-section-title mb-3">What they want from the app</h2>
          {wishes.length ? (
            <div className="adm-list">
              {wishes.map((v, i) => (
                <div key={i} className="adm-line px-3.5 py-2.5">
                  <div className="text-[14px]">{v.suggestion}</div>
                  <div className="mt-0.5 text-[12.5px] text-mutedbrown">
                    {dateLabel(v.created_at)} · voted {v.choice === "Other" ? v.other_name : v.choice}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty icon="list">None yet.</Empty>
          )}
        </section>
      </div>
    </>
  );
}
