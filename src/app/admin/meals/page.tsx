import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { AdminLink } from "@/components/admin/AdminLink";
import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { periodFrom } from "@/components/admin/period";
import { Bar, Empty, Stat } from "@/components/admin/ui";
import { MEAL_PROBLEMS, checkMeals, hasAnotherMain, type LoggedStop, type MealDish, type MealProblemKind } from "@/lib/mealChecks";

export const dynamic = "force-dynamic";

interface PlanRow {
  created_at: string;
  occasion: string | null;
  party_size: number | null;
  weekday: number | null;
  orders: LoggedStop[] | null;
}

const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "–");

const DISH = "venue_id, name, category, dish_role, meal_time, dish_type, drink_kind, dish_tags";
type Dish = MealDish & { venue_id: string };

/** What was ordered from each menu, in lots short enough for one address each. */
function inLots(ordered: Map<string, Set<string>>) {
  const lots: { menus: Set<string>; names: Set<string>; letters: number }[] = [];
  for (const [menu, names] of ordered) {
    for (const name of names) {
      let lot = lots[lots.length - 1];
      if (!lot || lot.letters > 4000) lots.push((lot = { menus: new Set(), names: new Set(), letters: 0 }));
      if (!lot.menus.has(menu)) lot.letters += menu.length + 3;
      if (!lot.names.has(name)) lot.letters += encodeURIComponent(name).length + 9;
      lot.menus.add(menu);
      lot.names.add(name);
    }
  }
  return lots;
}
/** A name in a list the database reads: the commas, brackets and quotes in it are its own. */
const quoted = (name: string) => `"${name.replace(/[\\"]/g, "\\$&")}"`;

/**
 * Meal check: what real plans served, against the rules for an intentional
 * meal (mealChecks.ts). The weekly look at the planner's food, from the
 * dishes every plan has recorded since 0097. The team's own plans are left
 * out. A problem here is the planner's to-do list, or a menu to fix.
 *
 * Only the dishes that were ordered are read (28 Dec 2026). A week of plans
 * used to bring every dish of every place in them, a megabyte and a half.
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
        .order("created_at", { ascending: false })
        .order("id");
      if (period.since) q = q.gte("created_at", period.since);
      return q.range(a, b);
    },
    1000,
    // A week fits in one page; more is asked for three at a time.
    period.key === "7" ? 1 : 3
  );
  const stops = plans.flatMap((p) => p.orders ?? []);

  // The places those plans went to, and what was ordered from each menu: a branch's is the kitchen's it shares.
  const venueIds = [...new Set(stops.map((s) => s.venue_id))];
  const venues = (
    await Promise.all(
      Array.from({ length: Math.ceil(venueIds.length / 100) }, (_, i) =>
        fetchAllRows<{ id: string; name: string; menu_shared_from: string | null }>((a, b) => db.from("venues").select("id, name, menu_shared_from").in("id", venueIds.slice(i * 100, (i + 1) * 100)).order("id").range(a, b))
      )
    )
  ).flat();
  const kitchen = new Map(venues.map((v) => [v.id, v.menu_shared_from || v.id]));
  const kitchenOf = (venueId: string) => kitchen.get(venueId) ?? venueId;
  const name = new Map(venues.map((v) => [v.id, v.name]));

  const ordered = new Map<string, Set<string>>();
  for (const s of stops) {
    const names = ordered.get(kitchenOf(s.venue_id)) ?? new Set();
    for (const l of s.items) if (!l.door) names.add(l.item);
    ordered.set(kitchenOf(s.venue_id), names);
  }
  const dishes = await Promise.all(
    inLots(ordered).map((lot) =>
      fetchAllRows<Dish>((a, b) => db.from("menu_items").select(DISH).in("venue_id", [...lot.menus]).filter("name", "in", `(${[...lot.names].map(quoted).join(",")})`).order("id").range(a, b))
    )
  );
  const menus = new Map<string, Dish[]>();
  for (const m of dishes.flat()) menus.set(m.venue_id, (menus.get(m.venue_id) ?? []).concat(m));

  const checked = plans.map((p) => ({ p, found: checkMeals(p.orders ?? [], (id) => menus.get(kitchenOf(id)) ?? [], { occasion: p.occasion, party: p.party_size, weekday: p.weekday }) }));

  // Two people given the same main is only a problem where there was another to order: those menus alone are read for it.
  const doubted = [...new Set(checked.flatMap((c) => c.found.filter((f) => f.kind === "same_main").map((f) => kitchenOf(f.venueId))))];
  const mains = doubted.length
    ? await fetchAllRows<Pick<Dish, "venue_id" | "name" | "dish_type" | "dish_tags">>((a, b) => db.from("menu_items").select("venue_id, name, dish_type, dish_tags").eq("dish_role", "main").in("venue_id", doubted).order("id").range(a, b), 1000, 2)
    : [];
  const choice = new Set(doubted.filter((id) => hasAnotherMain(mains.filter((m) => m.venue_id === id))));

  const tally = new Map<MealProblemKind, { plans: number; examples: { when: string; id: string; venue: string; detail: string }[] }>();
  let clean = 0;
  for (const { p, found: all } of checked) {
    const found = all.filter((f) => f.kind !== "same_main" || choice.has(kitchenOf(f.venueId)));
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
