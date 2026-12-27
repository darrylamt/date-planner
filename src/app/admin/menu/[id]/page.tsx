import { notFound } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { MenuEditor, type MenuScope } from "@/components/admin/MenuEditor";
import { VenueHead } from "@/components/admin/VenueHead";
import type { MenuItem } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Older than this and the page offers to say the prices are still right. The badge's own rule (adminCounts.ts). */
const OLD_DAYS = 90;

/**
 * One venue's menu, for the menus role (0095) and admins. It writes as the
 * signed-in login, which 0095 allows for menu_items and nothing else here.
 */
export default async function AdminMenuPage({ params }: { params: { id: string } }) {
  const supabase = await adminDataClient(["menus"]);
  const { data: v } = await supabase.from("venues").select("id, name, type, is_active, menu_shared_from, price_source, areas(name)").eq("id", params.id).maybeSingle();
  if (!v) notFound();
  const venue = v as unknown as { id: string; name: string; type: string; is_active: boolean; menu_shared_from: string | null; price_source: string | null; areas: { name: string } | null };
  const ownerId = venue.menu_shared_from || venue.id;

  const [{ count: sharers }, items, owner] = await Promise.all([
    supabase.from("venues").select("id", { count: "exact", head: true }).eq("menu_shared_from", ownerId),
    fetchAllRows<MenuItem>((from, to) =>
      supabase.from("menu_items").select("*").in("venue_id", [...new Set([ownerId, venue.id])]).order("id").range(from, to)
    ),
    ownerId !== venue.id ? supabase.from("venues").select("name").eq("id", ownerId).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const latest = items.reduce((at, i) => (i.updated_at && i.updated_at > at ? i.updated_at : at), "");
  const age = latest ? Math.floor((Date.now() - Date.parse(latest)) / 86_400_000) : null;
  const scope: MenuScope = {
    venueId: venue.id,
    venueName: venue.name,
    venueType: venue.type,
    ownerId,
    ownerName: (owner.data as { name: string } | null)?.name ?? venue.name,
    branches: (sharers ?? 0) + 1,
    age: age !== null && age > OLD_DAYS ? age : null,
    priceUnknown: venue.price_source === "unknown",
  };

  return (
    <div className="max-w-[980px]">
      <VenueHead at="menu" venue={{ id: venue.id, name: venue.name, area: venue.areas?.name ?? null, active: venue.is_active }} />
      <MenuEditor scope={scope} items={items} />
    </div>
  );
}
