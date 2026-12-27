import { AdminLink } from "@/components/admin/AdminLink";
import { Bars } from "@/components/admin/Bars";
import { PagedTable } from "@/components/admin/PagedTable";
import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { Views } from "@/components/admin/Views";
import { dateLabel } from "@/components/admin/dates";
import { moved, periodFrom, share } from "@/components/admin/period";
import { Bar, Empty, Stat } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { COVERAGE_KINDS, areaCoverage, areaMiddles, type CoverageVenue } from "@/lib/coverage";
import { ASKED_COLUMNS, WENT_OUTSIDE, demandStats, type Asked } from "@/lib/demandStats";
import { fetchAllRows } from "@/lib/fetchAll";
import { menuStats } from "@/lib/menuStats";

export const dynamic = "force-dynamic";

/**
 * What people ask plans for, and where Duro has too little to answer them.
 * The one question it is here for is where to add places next. The team's
 * own tests are left out.
 */
export default async function AdminPlansPage({ searchParams }: { searchParams: { period?: string } }) {
  const db = await adminDataClient();
  const period = periodFrom(searchParams.period, "30");

  const asked = () => db.from("plan_demand").select("*", { count: "exact", head: true }).eq("team", false);
  /** The window before this one, counted and never fetched. There is none before all time. */
  const before = async (q: ReturnType<typeof asked>) => (period.since && period.before ? ((await q.gte("created_at", period.before).lt("created_at", period.since)).count ?? 0) : null);

  const [rows, areas, venues, covers, menus, was, wasUnmet, wasOutside] = await Promise.all([
    fetchAllRows<Asked>(
      (a, b) => {
        let q = db.from("plan_demand").select(ASKED_COLUMNS).eq("team", false).order("id");
        if (period.since) q = q.gte("created_at", period.since);
        return q.range(a, b) as unknown as PromiseLike<{ data: Asked[] | null; error: unknown }>;
      },
      1000,
      // A month fits in one page of rows; longer is asked for three at a time.
      period.days && period.days <= 30 ? 1 : 3
    ),
    fetchAllRows<{ id: string; name: string }>((a, b) => db.from("areas").select("id, name").order("id").range(a, b)),
    fetchAllRows<CoverageVenue>((a, b) =>
      db
        .from("venues")
        .select("id, area_id, type, lat, lng, is_active, business_status, is_free, price_source, avg_cost_per_person_ghs, menu_shared_from, entry_fee_ghs")
        .neq("type", "stay")
        .order("id")
        .range(a, b)
    ),
    fetchAllRows<{ venue_id: string }>((a, b) => db.from("venue_schedules").select("venue_id").not("cover_ghs", "is", null).order("id").range(a, b)),
    menuStats(),
    before(asked()),
    before(asked().eq("outcome", "no_match")),
    before(asked().or(WENT_OUTSIDE)),
  ]);

  const coverage = areaCoverage(areas, venues, new Set([...menus].filter(([, m]) => m.items > 0).map(([id]) => id)), new Set(covers.map((c) => c.venue_id)));
  const s = demandStats(rows, coverage, areaMiddles(venues.filter((v) => v.is_active)));
  const [unmet, outside] = [share(s.unmet, s.asked), share(s.outside, s.asked)];
  const plans = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "plan" : "plans"}`;

  return (
    <>
      <Bar>
        <PeriodPicker current={period.key} fallback="30" />
      </Bar>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Plans asked for" value={s.asked} change={moved(s.asked, was)} />
        <Stat label="Nothing fitted" value={unmet === null ? "–" : `${unmet}%`} note={plans(s.unmet)} change={moved(unmet, share(wasUnmet, was))} unit="%" fewer />
        <div className="max-lg:col-span-2">
          <Stat label="Went outside the area" value={outside === null ? "–" : `${outside}%`} note={plans(s.outside)} change={moved(outside, share(wasOutside, was))} unit="%" fewer />
        </div>
      </div>
      <Views
        views={[
          {
            id: "next",
            label: "What to add next",
            body: s.next.length ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {s.next.map((c) => (
                  <NextArea key={c.id} area={c} />
                ))}
              </div>
            ) : (
              <Empty>Every area can fill an outing, and nobody went without.</Empty>
            ),
          },
          {
            id: "areas",
            label: "Areas",
            n: s.areas.length,
            body: (
              <PagedTable
                search="Area"
                unit="areas"
                empty="Nobody asked for an area in this time."
                head={
                  <>
                    <th>Area</th>
                    <th className="text-right">Asked</th>
                    <th className="text-right">Nothing fitted</th>
                    <th className="hidden text-right md:table-cell">Went outside</th>
                    <th className="hidden text-right sm:table-cell">Places</th>
                    <th className="hidden text-right md:table-cell">No price</th>
                  </>
                }
                rows={s.areas.map((a) => ({
                  id: a.id,
                  find: a.name,
                  cells: (
                    <>
                      <td className="font-semibold">{a.name}</td>
                      <td className="text-right tabular-nums">{a.asked}</td>
                      <td className="text-right tabular-nums">
                        {a.unmet ? (
                          <>
                            <b className="font-semibold">{a.unmet}</b> <span className="text-mutedbrown">· {share(a.unmet, a.asked)}%</span>
                          </>
                        ) : (
                          <span className="text-mutedbrown">–</span>
                        )}
                      </td>
                      <td className="hidden text-right tabular-nums md:table-cell">{a.outside || <span className="text-mutedbrown">–</span>}</td>
                      <td className="hidden text-right tabular-nums sm:table-cell">{a.held}</td>
                      <td className="hidden text-right tabular-nums md:table-cell">{a.waiting || <span className="text-mutedbrown">–</span>}</td>
                    </>
                  ),
                }))}
              />
            ),
          },
          {
            id: "refused",
            label: "Nothing fitted",
            n: s.unmet,
            body: (
              <div className="grid grid-cols-1 gap-8">
                <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-3">
                  <Bars title="Why" rows={s.refusals.why} of={s.unmet} />
                  <Bars title="How often, by budget" rows={s.refusals.budget} />
                  <Bars title="How often, by town" rows={s.refusals.town} />
                </div>
                <PagedTable
                  unit="plans"
                  empty="Everybody got a plan."
                  head={
                    <>
                      <th>Where</th>
                      <th className="hidden md:table-cell">For</th>
                      <th className="hidden sm:table-cell">Budget</th>
                      <th className="hidden sm:table-cell">Why not</th>
                      <th className="text-right">Asked</th>
                    </>
                  }
                  rows={s.refusals.list.map((r, i) => ({
                    id: `${r.at}${i}`,
                    cells: (
                      <>
                        <td>
                          <b className="font-semibold">{r.where}</b>
                          <div className="text-[13px] text-mutedbrown sm:hidden">
                            {r.why} · {r.budget}
                          </div>
                        </td>
                        <td className="hidden md:table-cell">{r.what}</td>
                        <td className="hidden whitespace-nowrap sm:table-cell">{r.budget}</td>
                        <td className="hidden sm:table-cell" title={r.said ?? undefined}>
                          {r.why}
                        </td>
                        <td className="whitespace-nowrap text-right tabular-nums !text-mutedbrown">{dateLabel(r.at)}</td>
                      </>
                    ),
                  }))}
                />
              </div>
            ),
          },
          {
            id: "choices",
            label: "What they choose",
            body: (
              <div className="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
                <Bars title="For what" rows={s.choices.occasion} of={s.asked} />
                <Bars title="Budget" rows={s.choices.budget} of={s.asked} />
                <Bars title="Day" rows={s.choices.day} of={s.asked} />
                <Bars title="Where" rows={s.choices.where} of={s.asked} />
                <Bars title="How many people" rows={s.choices.people} of={s.asked} />
                <Bars title="Town" rows={s.choices.town} of={s.asked} />
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

/** One area worth adding to: what it has, and the quickest way to give it more. */
function NextArea({ area: c }: { area: ReturnType<typeof demandStats>["next"][number] }) {
  const said = [`${c.asked} asked`, c.unmet ? `${c.unmet} got nothing` : "", c.outside ? `${c.outside} went outside` : ""].filter(Boolean).join(" · ");
  return (
    <article className="adm-card">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[15.5px] font-bold">{c.name}</h2>
        <span className="text-[13.5px] text-mutedbrown">{c.asked ? said : "Not asked for yet"}</span>
      </header>
      {/* The kinds it is short of are the way to find some. */}
      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        {COVERAGE_KINDS.map((k) => {
          const n = <span className="block text-[17px] font-bold tabular-nums">{c.byKind[k.id]}</span>;
          return c.look.includes(k) ? (
            <AdminLink
              key={k.id}
              href={`/admin/discover?area=${encodeURIComponent(c.name)}&what=${encodeURIComponent(k.discover)}`}
              aria-label={`${c.byKind[k.id]} ${k.label}. Find ${k.discover} in ${c.name}`}
              className="rounded-[10px] px-1 py-2 text-[12.5px] transition hover:brightness-95"
              style={{ background: "var(--a-warn-bg)", color: "var(--a-warn)" }}
            >
              {n}
              {k.label}
              <span className="mt-0.5 block font-semibold underline underline-offset-2">Find</span>
            </AdminLink>
          ) : (
            <div key={k.id} className="rounded-[10px] px-1 py-2 text-[12.5px]" style={{ background: "var(--a-sunken)" }}>
              {n}
              {k.label}
            </div>
          );
        })}
      </div>
      {/* Half the places on file wait for a price, and pricing one is quicker than finding somewhere new. */}
      {c.waiting ? (
        <AdminLink href={`/admin/unpriced?area=${encodeURIComponent(c.name)}`} className={`mt-3 ${c.fixedByPricing ? "btn" : "btn2"} btnsm`}>
          Price {c.waiting} {c.waiting === 1 ? "place" : "places"}
          {c.fixedByPricing ? " and plans work here" : ""}
        </AdminLink>
      ) : null}
    </article>
  );
}
