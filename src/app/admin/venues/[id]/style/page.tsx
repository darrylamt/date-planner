import { notFound } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { VenueHead } from "@/components/admin/VenueHead";
import { MenuStyleEditor } from "@/components/venue/MenuStyleEditor";
import { DEFAULT_STYLE, type MenuStyle } from "@/lib/menuStyle";
import { menuPath } from "@/lib/menuPage";

export const dynamic = "force-dynamic";

/** The admin's way into a venue's menu page look (0111), the same editor the venue has. */
export default async function AdminVenueStylePage({ params }: { params: { id: string } }) {
  const db = await adminDataClient();
  const [{ data: v }, { data: st }] = await Promise.all([
    db.from("venues").select("id, name, is_active, areas(name)").eq("id", params.id).maybeSingle(),
    db.from("venue_menu_style").select("logo_url, cover_url, theme, accent, heading_font, body_font").eq("venue_id", params.id).maybeSingle(),
  ]);
  const venue = v as unknown as { id: string; name: string; is_active: boolean; areas: { name: string } | null } | null;
  if (!venue) notFound();
  const initial: MenuStyle = { ...DEFAULT_STYLE, ...((st ?? {}) as Partial<MenuStyle>) };

  return (
    <div className="max-w-[1100px]">
      <VenueHead at="style" venue={{ id: venue.id, name: venue.name, area: venue.areas?.name ?? null, active: venue.is_active }} />
      {/* The portal's own editor, in the portal's own colours. */}
      <div className="planner adm-portal">
        <MenuStyleEditor venueId={venue.id} venueName={venue.name} initial={initial} menuHref={menuPath(venue.id, venue.name, venue.areas?.name)} />
      </div>
    </div>
  );
}
