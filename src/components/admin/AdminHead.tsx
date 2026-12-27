"use client";

import { useEffect, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Help } from "./Help";
import { Skeleton } from "./Skeleton";
import { cameFrom, useCounts, useGoing } from "./adminLive";
import { placeOf, sectionsFor, tabsOf, type Access, type AdminPage, type Counts } from "./adminNavModel";

/** A page's number, or nothing when there is nothing waiting. */
export function Count({ page, counts }: { page: AdminPage; counts: Counts | null }) {
  const n = counts && page.badge ? page.badge(counts) : 0;
  if (!n) return null;
  return (
    <span className="adm-count" data-urgent={page.urgent?.(counts!) ? "" : undefined}>
      {n > 999 ? "999+" : n}
    </span>
  );
}

/**
 * The top of every page: the section's name, the "?", and its pages as tabs.
 *
 * Part of the frame rather than of the page, so it stands still while the
 * page under it changes, and the tab lights up at the click. One thing's own
 * page (a venue, a stay) has no tabs, only the way back.
 */
export function AdminHead({ access }: { access: Access }) {
  const pathname = usePathname();
  const going = useGoing();
  const counts = useCounts();
  const sections = useMemo(() => sectionsFor(access), [access]);
  const strip = useRef<HTMLElement>(null);
  const at = going ?? pathname;
  const place = placeOf(at, sections);
  const page = place?.page;

  // On a phone the tabs run off the side: bring the one in use into view, and again once the numbers have widened them.
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && strip.current) strip.current.scrollTo({ left: el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2 });
  }, [page?.href, counts]);

  if (!place || !page) return null;
  const tabs = tabsOf(place.section);
  const own = page.href === at;

  if (!own || page.button) {
    // "Add a stay" goes back to Stays, not to the section's first tab.
    const back = page.button ? (tabs.find((t) => page.href.startsWith(`${t.href}/`)) ?? tabs[0]) : page;
    return (
      <AdminLink href={cameFrom(back.href)} className="adm-back">
        <AdminIcon name="back" size={15} /> {back.label}
      </AdminLink>
    );
  }
  if (place.section.id === "today") return null;
  return (
    <div className="adm-head">
      <div className="adm-head-title">
        <h1>{place.section.label}</h1>
        {page.help ? (
          <Help key={page.href} about={page.label}>
            {page.help}
          </Help>
        ) : null}
      </div>
      {tabs.length > 1 ? (
        <nav ref={strip} className="adm-tabs" aria-label={place.section.label}>
          {tabs.map((t) => (
            <AdminLink key={t.href} href={t.href} className="adm-tab" aria-current={t.href === page.href ? "page" : undefined}>
              {t.label}
              <Count page={t} counts={counts} />
            </AdminLink>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

/**
 * The page itself. From a click until the next page arrives, that page's
 * shape is laid over this one, after a moment, so a page that was already
 * loaded by the time of the click never flickers.
 */
export function AdminBody({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const going = useGoing();
  return (
    <div className="adm-body">
      {children}
      {going && going !== pathname ? (
        <div className="adm-ghost">
          <div>
            <Skeleton />
          </div>
        </div>
      ) : null}
    </div>
  );
}
