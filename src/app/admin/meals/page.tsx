import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { AdminLink } from "@/components/admin/AdminLink";
import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { periodFrom } from "@/components/admin/period";
import { Bar, Empty, Stat } from "@/components/admin/ui";
import { MEAL_PROBLEMS, checkMeals, type LoggedStop, type MealProblemKind } from "@/lib/mealChecks";
import type { MenuItem } from "@/lib/types";

export const dynamic = "force-dynamic";

interface PlanRow {
  created_at: string;
  occasion: string | null;
  party_size: number | null;
  weekday: number | null;
  orders: LoggedStop[] | null;
}

const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "–");

/** `list` in lots of `size`, for asking about many rows by id. */
const lots = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Meal check: what real plans served, against the rules for an intentional
 * meal (mealChecks.ts). The weekly look at the planner's food, from the
 * dishes every plan has recorded since 0097. The team's own plans are left
 * out. A problem here is the planner's to-do list, or a menu to fix.
 */
export default async function AdminMealsPage({ searchParams }: { searchParams: { period?: string } }) {
  const db = await adminDataClient(["menus"]);
  const period = periodFrom(searchParams.period);

  const plans = await fetchAllRows<PlanRow>(
    (a, b) => {
      let q = db
        .from("plan_demand")
        .select("created_at, occasion, party_size, weekday, orders")
        .not("orders", "is", null)
        .eq("team", false)
        .order("created_at", { ascending: false });
      if (period.since) q = q.gte("created_at", period.since);
      return q.range(a, b);
    },
    1000,
    // A week fits in one page; more is asked for three at a time.
    period.key === "7" ? 1 : 3
  ).catch(() => [] as PlanRow[]);

  // The menus those plans ordered from, a branch read from the kitchen it shares: two rounds, however many places there are.
  const venueIds = [...new Set(plans.flatMap((p) => (p.orders ?? []).map((s) => s.venue_id)))];
  const venues = (
    await Promise.all(lots(venueIds, 150).map(async (ids) => (await db.from("venues").select("id, name, menu_shared_from").in("id", ids)).data ?? []))
  ).flat() as { id: string; name: string; menu_shared_from: string | null }[];
  const owner = new Map(venues.map((v) => [v.id, v.menu_shared_from || v.id]));
  const name = new Map(venues.map((v) => [v.id, v.name]));
  const menus = new Map<string, MenuItem[]>();
  const dishes = await Promise.all(
    lots([...new Set(owner.values())], 25).map((ids) =>
      fetchAllRows<Record<string, unknown>>((a, b) =>
        db.from("menu_items").select("venue_id, name, category, dish_role, meal_time, dish_type, drink_kind, dish_tags").in("venue_id", ids).order("id").range(a, b)
      )
    )
  );
  for (const m of dishes.flat() as unknown as MenuItem[]) menus.set(m.venue_id, [...(menus.get(m.venue_id) ?? []), m]);
  const menuOf = (venueId: string) => menus.get(owner.get(venueId) ?? venueId) ?? [];

  const tally = new Map<MealProblemKind, { plans: number; examples: { when: string; id: string; venue: string; detail: string }[] }>();
  let clean = 0;
  for (const p of plans) {
    const found = checkMeals(p.orders ?? [], menuOf, { occasion: p.occasion, party: p.party_size, weekday: p.weekday });
    if (!found.length) clean++;
    for (const kind of new Set(found.map((f) => f.kind))) {
      const t = tally.get(kind) ?? { plans: 0, examples: [] };
      t.plans++;
      for (const f of found.filter((x) => x.kind === kind)) {
        if (t.examples.length < 6) t.examples.push({ when: p.created_at, id: f.venueId, venue: name.get(f.venueId) ?? "A venue", detail: f.detail });
      }
      tally.set(kind, t);
    }
  }
  const rows = [...tally.entries()].sort((a, b) => b[1].plans - a[1].plans);

  return (
    <>
      <Bar>
        <PeriodPicker current={period.key} />
      </Bar>
      {plans.length ? (
        <div className="mb-6 grid max-w-[560px] grid-cols-2 gap-3">
          <Stat label="Plans checked" value={plans.length} />
          <Stat label="Nothing wrong" value={pct(clean, plans.length)} />
        </div>
      ) : null}
      {!plans.length ? (
        <Empty icon="search">No plans with food in this time.</Empty>
      ) : !rows.length ? (
        <Empty>Every meal made sense.</Empty>
      ) : (
        <div className="grid max-w-[980px] grid-cols-1 gap-6">
          {rows.map(([kind, t]) => (
            <section key={kind}>
              <div className="mb-2 flex flex-wrap items-baseline gap-x-2.5">
                <h2 className="adm-section-title">{MEAL_PROBLEMS[kind]}</h2>
                <span className="text-[13.5px] tabular-nums text-mutedbrown">
                  {t.plans} {t.plans === 1 ? "plan" : "plans"}, {pct(t.plans, plans.length)}
                </span>
              </div>
              <div className="adm-list">
                {t.examples.map((e, i) => (
                  <AdminLink key={i} href={`/admin/menu/${e.id}`} className="adm-row !min-h-[44px] text-[14px]">
                    <span className="w-[52px] shrink-0 tabular-nums text-mutedbrown">{new Date(e.when).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Accra" })}</span>
                    <span className="min-w-0 flex-1 truncate">
                      <b className="font-semibold">{e.detail}</b> <span className="text-mutedbrown">{e.venue}</span>
                    </span>
                    <AdminIcon name="arrow" size={15} />
                  </AdminLink>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
