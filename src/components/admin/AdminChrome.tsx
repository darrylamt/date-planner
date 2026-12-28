"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Help } from "./Help";
import { CommandPalette } from "./CommandPalette";
import { forgetCounts, refreshCounts, useCounts, useGoing } from "./adminLive";
import { placeOf, sectionsFor, tabsOf, waitingIn, type Access, type AdminSection } from "./adminNavModel";

/** How many sections fit along the bottom of a phone before "More". */
const ON_THE_BAR = 4;
/** Words short enough for the phone's bar. */
const SHORT: Record<string, string> = { menus: "Menus", shops: "Cakes" };

/**
 * The admin's frame: ten sections down the side, the search, and on a phone
 * a bar along the top saying where you are and one along the bottom for
 * where you go most.
 *
 * It asks for its own numbers (adminLive.ts), so no page waits on a badge.
 */
export function AdminChrome({ email, access }: { email: string; access: Access }) {
  const pathname = usePathname();
  const router = useRouter();
  const going = useGoing();
  const counts = useCounts();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const sections = useMemo(() => sectionsFor(access), [access]);
  const place = placeOf(going ?? pathname, sections);
  const own = place?.page.href === (going ?? pathname);

  // Navigating closes the drawer, or the next page opens under it.
  useEffect(() => setDrawer(false), [pathname, going]);
  // Open, the cursor is in it; shut, back on what opened it, unless the search box has it by then.
  const closer = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!drawer) return;
    const opener = document.activeElement;
    const menu = closer.current?.closest(".adm-sidebar");
    closer.current?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (opener instanceof HTMLElement && (now === document.body || menu?.contains(now))) opener.focus({ preventScroll: true });
    };
  }, [drawer]);

  // The browser's tab says which page it is, for anybody with six of them open.
  useEffect(() => {
    if (!place || !own) return;
    const name = place.page.label;
    document.title = place.section.id === "today" ? "Duro! admin" : `${name} · Duro! admin`;
  }, [place, own]);

  // The numbers: now, and again whenever this tab is come back to.
  useEffect(() => {
    refreshCounts();
    const back = () => document.visibilityState === "visible" && refreshCounts();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  // Ctrl K or ⌘K anywhere; "/" when not typing in a box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setPalette(true);
      } else if (e.key === "Escape") {
        setDrawer(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function signOut() {
    forgetCounts();
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const name = email.split("@")[0] || "you";
  const bar = sections.length <= ON_THE_BAR + 1 ? sections : sections.slice(0, ON_THE_BAR);

  const Waiting = ({ s }: { s: AdminSection }) => {
    const n = waitingIn(s, counts);
    return n ? (
      <span className="adm-count" data-urgent="">
        {n > 99 ? "99+" : n}
      </span>
    ) : null;
  };

  return (
    <>
      <aside className="adm-sidebar" data-open={drawer} aria-label="Admin">
        <div className="adm-brand">
          <Logo size={21} href="/admin" />
          {access.isAdmin ? null : <span className="adm-brand-tag">Team</span>}
          <button ref={closer} type="button" className="adm-icon-btn adm-drawer-close ml-auto" onClick={() => setDrawer(false)} aria-label="Close the menu">
            <AdminIcon name="x" size={18} />
          </button>
        </div>

        <button type="button" className="adm-search" onClick={() => (setDrawer(false), setPalette(true))}>
          <AdminIcon name="search" size={16} />
          <span>Search</span>
          <span className="adm-kbd">{mac ? "⌘K" : "Ctrl K"}</span>
        </button>

        <nav className="adm-nav" aria-label="Sections">
          {sections.map((s) => (
            // Shut by the press as well: to the page you are on already, nothing else happens.
            <AdminLink key={s.id} href={tabsOf(s)[0].href} className="adm-link" aria-current={place?.section.id === s.id ? "page" : undefined} onClick={() => setDrawer(false)}>
              <AdminIcon name={s.icon} size={18} />
              <span className="truncate">{s.label}</span>
              <Waiting s={s} />
            </AdminLink>
          ))}
        </nav>

        <div className="adm-foot">
          <span className="adm-avatar" aria-hidden="true">
            {name[0].toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold" title={email}>
            {name}
          </span>
          <a href="/" className="adm-icon-btn" title="Open the website" aria-label="Open the website">
            <AdminIcon name="external" size={16} />
          </a>
          <button type="button" onClick={signOut} className="adm-icon-btn" title="Sign out" aria-label="Sign out">
            <AdminIcon name="logout" size={16} />
          </button>
        </div>
      </aside>
      {drawer ? <div className="adm-scrim" onClick={() => setDrawer(false)} aria-hidden="true" /> : null}

      {/* The phone's bars. */}
      {bar.length > 1 ? (
        <nav className="adm-bottombar" aria-label="Main sections">
          {bar.map((s) => (
            <AdminLink key={s.id} href={tabsOf(s)[0].href} aria-current={place?.section.id === s.id ? "page" : undefined}>
              <AdminIcon name={s.icon} size={21} />
              <span className="max-w-full truncate">{SHORT[s.id] ?? s.label}</span>
              <Waiting s={s} />
            </AdminLink>
          ))}
          {bar.length < sections.length ? (
            <button type="button" onClick={() => setDrawer(true)} aria-current={place && !bar.some((s) => s.id === place.section.id) ? "page" : undefined}>
              <AdminIcon name="menu" size={21} />
              <span>More</span>
            </button>
          ) : null}
        </nav>
      ) : null}
      <PhoneTop
        title={place?.section.label ?? "Admin"}
        help={own && place?.page.help ? { about: place.page.label, text: place.page.help } : null}
        initial={name[0].toUpperCase()}
        onSearch={() => setPalette(true)}
        onMenu={() => setDrawer(true)}
      />

      {palette ? <CommandPalette counts={counts} access={access} onClose={() => setPalette(false)} /> : null}
    </>
  );
}

function PhoneTop({ title, help, initial, onSearch, onMenu }: { title: string; help: { about: string; text: string } | null; initial: string; onSearch: () => void; onMenu: () => void }) {
  return (
    <header className="adm-topbar">
      <h1 className="adm-topbar-title">{title}</h1>
      {help ? (
        <span className="ml-1.5 flex">
          <Help key={help.about} about={help.about}>
            {help.text}
          </Help>
        </span>
      ) : null}
      <button type="button" className="adm-icon-btn ml-auto" onClick={onSearch} aria-label="Search the admin">
        <AdminIcon name="search" size={20} />
      </button>
      <button type="button" className="adm-icon-btn" onClick={onMenu} aria-label="Open the menu">
        <span className="adm-avatar">{initial}</span>
      </button>
    </header>
  );
}
