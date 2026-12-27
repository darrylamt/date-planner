"use client";

import { AdminLink } from "./AdminLink";
import { useGoing } from "./adminLive";

export interface VenueTab {
  key: string;
  label: string;
  href: string;
}

/** The tabs of one thing's own pages, the pressed one lit at the click. */
export function VenueTabs({ tabs, at, label }: { tabs: VenueTab[]; at: string; label: string }) {
  const going = useGoing();
  const lit = tabs.find((t) => t.href === going)?.key ?? at;
  return (
    <nav className="adm-tabs" aria-label={label}>
      {tabs.map((t) => (
        <AdminLink key={t.key} href={t.href} className="adm-tab" aria-current={t.key === lit ? "page" : undefined}>
          {t.label}
        </AdminLink>
      ))}
    </nav>
  );
}
