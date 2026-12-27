import { adminDataClient } from "@/lib/adminAuth";
import { UnpricedVenues, type UnpricedRow } from "@/components/admin/UnpricedVenues";
import { waitingOnPrice } from "@/lib/budget";
import { fetchAllRows } from "@/lib/fetchAll";
import type { LoggedStop } from "@/lib/mealChecks";
import { menuStats } from "@/lib/menuStats";

export const dynamic = "force-dynamic";

interface Venue {
  id: string;
  name: string;
  type: string;
  is_free: boolean | null;
  is_active: boolean | null;
  business_status: string | null;
  menu_shared_from: string | null;
  avg_cost_per_person_ghs: number | null;
  price_source: string | null;
  entry_fee_ghs: number | null;
  areas: { name: string } | null;
}

/**
 * Places the planner is leaving out because nobody knows what they cost. The
 * list narrows itself to one area with `?area=Osu`, for the links from Plans.
 */
export default async function AdminUnpricedPage() {
  const supabase = await adminDataClient(["menus"]);
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [venues, menus, logged] = await Promise.all([
    fetchAllRows<Venue>(
      (a, b) =>
        supabase
          .from("venues")
          .select("id, name, type, is_free, is_active, business_status, menu_shared_from, avg_cost_per_person_ghs, price_source, entry_fee_ghs, areas(name)")
          .order("name")
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: Venue[] | null; error: unknown }>
    ),
    menuStats(),
    /*
     * Whose menu to get first: the places plans used at an estimate over the
     * last 30 days, for people who switched on places without menus
     * (PlanInputs.estimates; demand.ts marks those lines). Only the plans with
     * such a line are read. The team's own are left out.
     */
    fetchAllRows<{ orders: LoggedStop[] | null }>((a, b) =>
      supabase.from("plan_demand").select("orders").contains("orders", '[{"items":[{"estimate":true}]}]').eq("team", false).gte("created_at", since).order("created_at").range(a, b)
    ).catch(() => []),
  ]);

  const wanted = new Map<string, number>();
  for (const p of logged) for (const st of p.orders ?? []) if (st.items?.some((i) => i.estimate)) wanted.set(st.venue_id, (wanted.get(st.venue_id) ?? 0) + 1);

  // A branch is not unpriced because its menu is kept on another's row, so the menu counted is the one it uses.
  const hasMenu = (v: Venue) => (menus.get(v.menu_shared_from || v.id)?.items ?? 0) > 0;
  const rows: UnpricedRow[] = venues
    // One rule with the badge, following what the planner withholds (budget.ts waitingOnPrice).
    .filter((v) => waitingOnPrice(v, hasMenu(v)))
    .map((v) => ({
      id: v.id,
      name: v.name,
      type: v.type,
      area: v.areas?.name ?? "No area",
      off: !v.is_active,
      wanted: wanted.get(v.id) ?? 0,
      dishes: v.price_source === "unknown" ? menus.get(v.menu_shared_from || v.id)?.items ?? 0 : 0,
      marked: v.price_source === "unknown",
    }))
    // What takes one press first, then the most wanted. The rest stay by name.
    .sort((a, b) => Number(b.dishes > 0) - Number(a.dishes > 0) || b.wanted - a.wanted);

  return <UnpricedVenues rows={rows} />;
}
