import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { storeLink, type StoreCampaign } from "@/lib/links";
import { poster } from "./fonts";
import { MoreMenu } from "./MoreMenu";
import "./site.css";

/*
 * The frame of every public page.
 *
 * "full" is for pages people browse: the whole header, and the footer with
 * everything in it. "quiet" is for a page somebody was sent (a shared plan, a
 * bill, a place) or came to for one thing (signing in): the logo, one button,
 * and a line at the bottom.
 *
 * Neither links to /pro. The app opens the privacy policy, the terms, a guide,
 * an event and a film on this site, and Apple does not allow an app to lead
 * to paying outside the App Store.
 */
const NAV = [
  { href: "/menus", label: "Menus" },
  { href: "/blog", label: "Where to go" },
  { href: "/guide/lome", label: "Day trips" },
  { href: "/#venues", label: "For venues" },
];

const FOOT: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Go out",
    links: [
      { href: "/menus", label: "Menus and prices" },
      { href: "/blog", label: "Where to go in Accra" },
      { href: "/guide/lome", label: "Lomé in a day" },
      { href: "/get", label: "Get the app" },
    ],
  },
  {
    title: "Partners",
    links: [
      { href: "/venue/login", label: "Venue sign in" },
      { href: "/planner/login", label: "Event planner sign in" },
      { href: "/vendor/login", label: "Cake and flower shop sign in" },
      { href: "/vendor/apply", label: "Sell cakes and flowers" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/support", label: "Support" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
      { href: "/delete-account", label: "Delete your account" },
    ],
  },
];

export function Site({
  children,
  frame = "full",
  campaign = "home_page",
  current,
  action,
  brand,
  className = "",
  style,
}: {
  children: ReactNode;
  frame?: "full" | "quiet";
  /** Where App Store Connect should say an install came from. */
  campaign?: StoreCampaign;
  /** The page's own place in the header, to mark it. */
  current?: string;
  /** What stands where Get the app does. Null for nothing. */
  action?: ReactNode;
  /** A venue's own name and logo in place of ours, on a page it has styled. */
  brand?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const get =
    action === undefined ? (
      <a href={storeLink(campaign)} target="_blank" rel="noopener" className="s-btn s-btn-sm">
        Get the app
      </a>
    ) : (
      action
    );
  return (
    <div className={`s ${poster.variable} ${className}`} style={style}>
      <a href="#main" className="s-skip">
        Skip to the page
      </a>
      <header className="s-wrap s-head">
        {brand ?? (
          <span className="s-logo">
            <Logo size={24} />
          </span>
        )}
        {frame === "full" ? (
          <nav className="s-nav" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} prefetch={false} aria-current={current === n.href ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
        ) : null}
        {get}
        {frame === "full" ? (
          <MoreMenu>
            <summary aria-label="Menu">
              <svg className="s-bars" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="M4 8.5h16M4 15.5h16" />
              </svg>
              <svg className="s-x" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </summary>
            <nav aria-label="Main">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} prefetch={false} className="s-poster">
                  {n.label}
                </Link>
              ))}
            </nav>
          </MoreMenu>
        ) : null}
      </header>
      <main id="main">{children}</main>
      {frame === "full" ? (
        <footer className="s-foot">
          <div className="s-wrap s-foot-in">
            <span className="s-logo">
              <Logo size={34} href={null} />
            </span>
            <nav aria-label="Everything else">
              {FOOT.map((f) => (
                <div key={f.title}>
                  <h2 className="s-poster">{f.title}</h2>
                  <ul>
                    {f.links.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} prefetch={false}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <p className="s-foot-end">Plans in Accra, Kumasi and beyond. Prices are the venues’ own and can change before you arrive.</p>
          </div>
        </footer>
      ) : (
        <footer className="s-foot-small">
          <ul className="s-wrap">
            <li>
              <Link href="/" prefetch={false}>
                What is Duro!?
              </Link>
            </li>
            <li>
              <Link href="/support" prefetch={false}>
                Support
              </Link>
            </li>
            <li>
              <Link href="/privacy" prefetch={false}>
                Privacy
              </Link>
            </li>
            <li>
              <Link href="/terms" prefetch={false}>
                Terms
              </Link>
            </li>
          </ul>
        </footer>
      )}
    </div>
  );
}
