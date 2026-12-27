import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { listedMenus, menuUrl } from "@/lib/menuPage";
import { createCatalogClient } from "@/lib/supabase/server";
import { tidyName } from "@/lib/tidyName";
import { AskVenues, type AskVenue } from "@/components/admin/AskVenues";
import { NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

/**
 * Venues with an Instagram account and a menu on Duro!, the ones people keep
 * in their plans first, to be asked to share it with their own followers
 * (owner, 16 Nov 2026; growth idea 4). The owner turns Portal Pro on by hand
 * once one has agreed.
 */
export default async function AskVenuesPage() {
  const db = await adminDataClient(["social"]);
  type V = { id: string; name: string; instagram_handle: string | null; areas: { name: string } | null };
  type Asked = { venue_id: string; status: AskVenue["status"]; notes: string | null };
  const [venues, pull, menus, asked] = await Promise.all([
    fetchAllRows<V>(
      (a, b) =>
        db
          .from("venues")
          .select("id, name, instagram_handle, areas(name)")
          .eq("is_active", true)
          .in("type", ["restaurant", "lounge", "cafe", "activity"])
          .not("instagram_handle", "is", null)
          .order("id")
          .range(a, b) as never
    ),
    fetchAllRows<{ venue_id: string; effect: number }>((a, b) => db.from("venue_pull").select("venue_id, effect").order("venue_id").range(a, b) as never),
    // Kept in memory a few minutes and shared with plan-making.
    listedMenus(createCatalogClient()),
    db.from("venue_outreach").select("venue_id, status, notes"),
  ]);
  if (asked.error) return <NeedsMigration file="0116_blog_and_outreach.sql" />;

  const keeps = new Map(pull.map((p) => [p.venue_id, Number(p.effect) || 0]));
  const withMenu = new Set(menus.map((m) => m.id));
  const state = new Map((asked.data as Asked[]).map((r) => [r.venue_id, r]));
  const rows = venues
    .filter((v) => withMenu.has(v.id) && v.instagram_handle?.trim())
    .map(
      (v): AskVenue => ({
        id: v.id,
        name: tidyName(v.name),
        area: v.areas?.name ?? null,
        instagram: v.instagram_handle!.trim().replace(/^@/, ""),
        menu: menuUrl(v.id, v.name, v.areas?.name),
        status: state.get(v.id)?.status ?? "todo",
        notes: state.get(v.id)?.notes ?? "",
      })
    )
    .sort((a, b) => (keeps.get(b.id) ?? 0) - (keeps.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  return <AskVenues venues={rows} />;
}
