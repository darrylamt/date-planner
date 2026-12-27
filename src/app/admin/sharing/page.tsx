import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { moved, periodFrom, share } from "@/components/admin/period";
import { Bar, Empty, Stat } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { occasionName } from "@/lib/demandStats";
import { fetchAllRows } from "@/lib/fetchAll";

export const dynamic = "force-dynamic";

interface Step {
  created_at: string;
  kind: "view" | "plan_your_own" | "app_store";
  page: "shared_plan" | "get" | "home" | "name_poll" | "split";
  plan_slug: string | null;
  occasion: string | null;
}

/** Where somebody came from: what was shared, or a page of the site. */
type From = "plan" | "bill" | "home" | "get" | "poll";
const FROM: { id: From; label: string; shared: boolean }[] = [
  { id: "plan", label: "Shared plans", shared: true },
  { id: "bill", label: "Shared bills", shared: true },
  { id: "home", label: "Home page", shared: false },
  { id: "get", label: "Get the app page", shared: false },
  { id: "poll", label: "Name poll", shared: false },
];
/** /get reached from a shared plan carries that plan with it, and counts for the plan. */
const fromOf = (r: Step): From => (r.page === "shared_plan" || (r.page === "get" && r.plan_slug) ? "plan" : r.page === "split" ? "bill" : r.page === "name_poll" ? "poll" : r.page);

function counted(steps: Step[]) {
  const n = (kind: Step["kind"]) => steps.filter((r) => r.kind === kind).length;
  return { opened: n("view"), own: n("plan_your_own"), store: n("app_store"), plans: new Set(steps.filter((r) => r.kind === "view" && r.plan_slug).map((r) => r.plan_slug)).size };
}

/** A number and its share of the times it was opened. */
function Cell({ n, of }: { n: number; of?: number }) {
  return (
    <td className="text-right tabular-nums">
      {n || <span className="text-mutedbrown">–</span>}
      {n && of ? <span className="text-mutedbrown"> · {share(n, of)}%</span> : null}
    </td>
  );
}

/**
 * Whether a shared plan or bill brings anybody in: opened, "Plan your own"
 * pressed, the App Store badge pressed (share_events, 0070). Previews in a
 * chat don't count: a page counts itself once it runs.
 */
export default async function AdminSharingPage({ searchParams }: { searchParams: { period?: string } }) {
  const db = await adminDataClient();
  const period = periodFrom(searchParams.period, "30");
  const both = await fetchAllRows<Step>((a, b) => {
    let q = db.from("share_events").select("created_at, kind, page, plan_slug, occasion").order("id");
    if (period.before) q = q.gte("created_at", period.before);
    return q.range(a, b);
  });
  // By the moment, not by the text: the database writes its times a little differently.
  const start = period.since ? Date.parse(period.since) : 0;
  const steps = both.filter((r) => Date.parse(r.created_at) >= start);
  const now = counted(steps);
  const was = period.since ? counted(both.filter((r) => Date.parse(r.created_at) < start)) : null;

  const places = FROM.map((f) => ({ ...f, ...counted(steps.filter((r) => fromOf(r) === f.id)) })).filter((f) => f.shared || f.store || f.opened);
  const plans = steps.filter((r) => fromOf(r) === "plan");
  const occasions = [...new Set(plans.map((r) => r.occasion))].map((o) => ({ o, ...counted(plans.filter((r) => r.occasion === o)) })).sort((a, b) => b.opened - a.opened || b.store - a.store);

  return (
    <>
      <Bar>
        <PeriodPicker current={period.key} fallback="30" />
      </Bar>
      <div className="mb-7 grid grid-cols-3 gap-3">
        <Stat label="Links opened" value={now.opened} change={was && moved(now.opened, was.opened)} />
        <Stat label="Plan your own" value={now.own} change={was && moved(now.own, was.own)} />
        <Stat label="To the App Store" value={now.store} change={was && moved(now.store, was.store)} />
      </div>
      {steps.length ? (
        <div className="grid grid-cols-1 gap-8">
          <section className="min-w-0">
            <h2 className="adm-section-title mb-3">Where from</h2>
            <div className="adm-table">
              <table className="tbl w-full">
                <thead>
                  <tr>
                    <th>From</th>
                    <th className="text-right">Opened</th>
                    <th className="text-right">Plan your own</th>
                    <th className="text-right">
                      <span className="max-sm:hidden">To the </span>App Store
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {places.map((p) => (
                    <tr key={p.id}>
                      <td className="font-semibold">{p.label}</td>
                      <Cell n={p.opened} />
                      <Cell n={p.own} of={p.opened} />
                      <Cell n={p.store} of={p.opened} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {occasions.length ? (
            <section className="min-w-0">
              <h2 className="adm-section-title mb-3">Shared plans, by what they were for</h2>
              <div className="adm-table">
                <table className="tbl w-full">
                  <thead>
                    <tr>
                      <th>For</th>
                      <th className="text-right">Plans</th>
                      <th className="text-right">Opened</th>
                      <th className="hidden text-right sm:table-cell">Plan your own</th>
                      <th className="text-right">
                        <span className="max-sm:hidden">To the </span>App Store
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {occasions.map((x) => (
                      <tr key={x.o ?? ""}>
                        <td className="font-semibold">{occasionName(x.o)}</td>
                        <Cell n={x.plans} />
                        <Cell n={x.opened} />
                        <td className="hidden text-right tabular-nums sm:table-cell">{x.own || <span className="text-mutedbrown">–</span>}</td>
                        <Cell n={x.store} of={x.opened} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <Empty icon="share">Nobody opened a shared link in this time.</Empty>
      )}
    </>
  );
}
