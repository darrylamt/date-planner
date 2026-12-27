import { AdminIcon } from "./AdminIcon";
import { VenueTabs, type VenueTab } from "./VenueTabs";
import { menuPath } from "@/lib/menuPage";
import { adminAccess, allows, type StaffRole } from "@/lib/staff";

/** One place's own pages. Each names the staff role that may open it; the rest are for full admins. */
const TABS: { key: string; label: string; href: (id: string) => string; roles?: StaffRole[] }[] = [
  { key: "details", label: "Details", href: (id) => `/admin/venues/${id}` },
  { key: "menu", label: "Menu", href: (id) => `/admin/menu/${id}`, roles: ["menus"] },
  { key: "photos", label: "Photos", href: (id) => `/admin/photos/${id}`, roles: ["photos"] },
  { key: "qr", label: "QR stickers", href: (id) => `/admin/venues/${id}/qr` },
  { key: "style", label: "Menu page look", href: (id) => `/admin/venues/${id}/style` },
];

/**
 * The top of one place's pages: its name, and tabs between its details, menu,
 * photos and stickers. They were five separate pages reached from three
 * different lists, each with its own way back.
 */
export async function VenueHead({ venue, at, end }: { venue: { id: string; name: string; area: string | null; active?: boolean; type?: string }; at: string; end?: React.ReactNode }) {
  const access = await adminAccess();
  const tabs: VenueTab[] = TABS.filter((t) => allows(access, t.roles)).map((t) => ({ key: t.key, label: t.label, href: t.href(venue.id) }));
  return (
    <div className="adm-venue-head">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1>{venue.name}</h1>
        {venue.area ? <span className="text-[14px] text-mutedbrown">{venue.area}</span> : null}
        {venue.active === false ? <span className="badge b-off">Switched off</span> : null}
        <div className="ml-auto flex flex-wrap gap-2">
          {end}
          <a href={menuPath(venue.id, venue.name, venue.area ?? undefined)} target="_blank" rel="noopener" className="btn2 btnsm">
            <AdminIcon name="external" size={15} /> Its public page
          </a>
        </div>
      </div>
      {tabs.length > 1 ? <VenueTabs tabs={tabs} at={at} label={venue.name} /> : null}
    </div>
  );
}
