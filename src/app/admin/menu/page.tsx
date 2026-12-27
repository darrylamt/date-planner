import { adminDataClient } from "@/lib/adminAuth";
import { menuStats } from "@/lib/menuStats";
import { MenuList, type MenuListRow } from "@/components/admin/MenuList";

export const dynamic = "force-dynamic";

/** Older than this and the prices are worth reading again: the badge's own rule (adminCounts.ts). */
const OLD_MS = 90 * 86_400_000;
/** Under this many of what a place serves, everybody in a group is given the same thing. */
const FEW = 5;
/** Where somebody sits down to eat or drink. */
const EATING = new Set(["restaurant", "cafe", "lounge", "dessert"]);

/**
 * Every menu, the shortest first (0095: the menus role, and admins).
 *
 * Three pages in one since 27 Dec 2026: this list, the thin menus and the
 * bulk price editor were three lists of the same places, each with its own
 * way to edit a menu.
 */
export default async function MenusDeskPage() {
  const supabase = await adminDataClient(["menus"]);
  const [{ data: venues }, stats] = await Promise.all([
    // Not places to stay: those are priced by their rooms.
    supabase.from("venues").select("id, name, type, menu_shared_from, areas(name)").eq("is_active", true).neq("type", "stay").order("name"),
    menuStats(),
  ]);
  const list = (venues ?? []) as unknown as { id: string; name: string; type: string; menu_shared_from: string | null; areas: { name: string } | null }[];

  const rows: MenuListRow[] = list.map((v) => {
    /*
     * Through the share: the Honeysuckle branches are priced from the Osu
     * row, and counting by their own ids put four full menus on a list of
     * work that does not exist.
     */
    const s = stats.get(v.menu_shared_from || v.id);
    const own = stats.get(v.id);
    const n = s?.byCategory ?? {};
    const food = (n.main ?? 0) + (n.starter ?? 0) + (n.dessert ?? 0) + (n.other ?? 0);
    const eats = EATING.has(v.type);
    return {
      id: v.id,
      name: v.name,
      area: v.areas?.name ?? "",
      type: v.type,
      dishes: s?.items ?? 0,
      updated: s?.latest ?? null,
      shared: Boolean(v.menu_shared_from),
      none: eats && !s?.items,
      /*
       * Judged on what the place serves, in the order a plan would choose:
       * asking a bubble tea shop how many mains it has is the wrong question.
       * The same rule as the badge (adminCounts.ts).
       */
      few: (v.type === "restaurant" || v.type === "cafe") && (n.main ?? n.other ?? n.starter ?? n.dessert ?? n.drink ?? n.activity ?? 0) < FEW,
      // Half a menu: a dinner there goes out with nothing to drink priced, or a glass of wine for dinner.
      noDrinks: eats && v.type !== "dessert" && food > 0 && !n.drink,
      noFood: eats && v.type !== "lounge" && (n.drink ?? 0) > 0 && !food,
      // Each menu once, at the place that holds it.
      old: Boolean(own?.items && (!own.latest || Date.now() - Date.parse(own.latest) > OLD_MS)),
    };
  });

  return <MenuList rows={rows} />;
}
