import { adminDataClient } from "@/lib/adminAuth";
import { VenueTable, type VenueRow } from "@/components/admin/VenueTable";
import { waitingOnPrice } from "@/lib/budget";
import { fetchAllRows } from "@/lib/fetchAll";
import { ghs } from "@/lib/format";
import { menuStats } from "@/lib/menuStats";

export const dynamic = "force-dynamic";

/** What the list needs of a venue. Every column was 1.9 MB; the hours only have to be there. */
const COLUMNS =
  "id, name, type, is_active, is_free, business_status, avg_cost_per_person_ghs, price_source, entry_fee_ghs, menu_shared_from, google_place_id, first_period:opening_periods->0, areas(name)";

type VenueBit = {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  is_free: boolean | null;
  business_status: string | null;
  avg_cost_per_person_ghs: number | null;
  price_source: string | null;
  entry_fee_ghs: number | null;
  menu_shared_from: string | null;
  google_place_id: string | null;
  first_period: unknown;
  areas: { name: string } | null;
};

/** Older than this and a menu is worth reading again. */
const OLD_MENU_DAYS = 90;

/** Every place, and what each one is missing. */
export default async function AdminVenuesPage() {
  const supabase = await adminDataClient();
  const [venues, stats] = await Promise.all([
    fetchAllRows<VenueBit>(
      (a, b) => supabase.from("venues").select(COLUMNS).order("name").order("id").range(a, b) as unknown as PromiseLike<{ data: VenueBit[] | null; error: unknown }>,
      1000,
      2
    ),
    menuStats(),
  ]);

  const rows: VenueRow[] = venues.map((v) => {
    // Read through the share: a branch on another venue's menu has no dishes under its own id.
    const menu = stats.get(v.menu_shared_from || v.id);
    const dishes = menu?.items ?? 0;
    const menuAge = menu?.latest ? Math.floor((Date.now() - Date.parse(menu.latest)) / 86_400_000) : null;
    const noPrice = waitingOnPrice(v, dishes > 0);
    const each = Number(v.avg_cost_per_person_ghs) || 0;
    return {
      id: v.id,
      name: v.name,
      area: v.areas?.name ?? "No area",
      type: v.type,
      active: v.is_active,
      price: noPrice
        ? null
        : v.type === "stay"
          ? "Its rooms"
          : dishes
            ? `${dishes} ${dishes === 1 ? "dish" : "dishes"}`
            : v.is_free
              ? "Free"
              : each > 0
                ? `${ghs(each)} each`
                : v.entry_fee_ghs != null
                  ? Number(v.entry_fee_ghs) > 0
                    ? `${ghs(Number(v.entry_fee_ghs))} entry`
                    : "Free entry"
                  : null,
      noPrice,
      // Only what is in use: nobody is sent to a switched-off place on the wrong day.
      noHours: v.is_active && !v.first_period,
      notOnGoogle: v.is_active && !v.google_place_id,
      oldMenu: v.is_active && menuAge !== null && menuAge > OLD_MENU_DAYS,
      // A figure somebody typed, with no menu to check it against.
      byHand: v.is_active && !noPrice && dishes === 0 && !v.is_free && each > 0 && v.type !== "stay",
    };
  });

  return <VenueTable rows={rows} />;
}
