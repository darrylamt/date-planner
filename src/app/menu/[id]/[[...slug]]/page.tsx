import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache, type CSSProperties } from "react";
import { MenuBar } from "@/components/site/MenuBar";
import { MenuSheet } from "@/components/site/MenuSheet";
import { NearbyMenus } from "@/components/site/NearbyMenus";
import { Hours, OpenNow } from "@/components/site/OpenNow";
import { Pic } from "@/components/site/Pic";
import { Fig } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { parsePeriods, weekInWords } from "@/lib/hours";
import { appBanner, storeLink } from "@/lib/links";
import { placeFacts } from "@/lib/listCache";
import { MIN_ITEMS, brandOf, chainPath, ghs, loadChain, menuPath, menuUrl, monthYear, newest, slugify } from "@/lib/menuPage";
import { SHEET_COLUMNS, dishName, linesOn, menuSheet, tabsOf, type SheetItem } from "@/lib/menuSheet";
import { DEFAULT_STYLE, fontStack, fontsHref, palette, safeFont, validHex, type MenuStyle } from "@/lib/menuStyle";
import { SHARE_IMAGE, SITE_URL } from "@/lib/site";
import { createCatalogClient } from "@/lib/supabase/server";
import { tidyName } from "@/lib/tidyName";

/*
 * A venue's menu and prices, open to anyone and to Google (owner, 13 Nov
 * 2026). The shared links (/v/<id>) stay app-only as decided on 3 Nov; this
 * is the page people search for ("<place> menu prices") and the one a
 * table's QR sticker opens. Built once a day, so search traffic does not
 * become catalogue reads (supabase egress).
 *
 * Set as a printed menu since 28 Dec 2026 (lib/menuSheet.ts): it was a grid
 * of cards, each with a drawing where a photo would be, and nobody has added
 * a photo of a dish yet. A venue that has chosen its own look (0111, owner 14
 * Nov: logo, cover, light or dark, accent, fonts) keeps it; one that hasn't
 * wears ours and follows the reader's phone.
 */
export const revalidate = 86400;
export const dynamicParams = true;

type Item = SheetItem & { updated_at: string | null };
type V = {
  id: string;
  name: string;
  type: string;
  description: string | null;
  image_url: string | null;
  image_credit: string | null;
  is_active: boolean;
  menu_shared_from: string | null;
  opening_periods: unknown;
  instagram_handle: string | null;
  phone: string | null;
  google_maps_url: string | null;
  areas: { name: string; city: string | null } | null;
};

const KIND: Record<string, string> = { restaurant: "Restaurant", cafe: "Café", lounge: "Bar and lounge", dessert: "Desserts", wellness: "Spa", shop: "Shop" };
/** What is on the page: a menu, or what things cost where nothing is eaten. */
const FOOD = ["restaurant", "cafe", "lounge", "dessert"];

/** Read once for the page and its title. A failed read throws: the page then goes on as it was, rather than saying for a day that there is no menu. */
const load = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = createCatalogClient();
  const { data, error } = await db
    .from("venues")
    .select("id, name, type, description, image_url, image_credit, is_active, menu_shared_from, opening_periods, instagram_handle, phone, google_maps_url, areas(name, city)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  const v = data as unknown as V | null;
  if (!v || !v.is_active || v.type === "stay") return null;
  const [menu, look, chain, facts] = await Promise.all([
    db.from("menu_items").select(SHEET_COLUMNS).eq("venue_id", v.menu_shared_from || v.id).gt("price_ghs", 0).order("category").order("price_ghs").limit(600),
    db.from("venue_menu_style").select("logo_url, cover_url, theme, accent, heading_font, body_font").eq("venue_id", v.id).maybeSingle(),
    // Other branches of the same brand: the page links to the brand's page (menuPage.ts, chains).
    loadChain(db, slugify(brandOf(v.name))).catch(() => null),
    placeFacts().catch(() => null),
  ]);
  if (menu.error) throw menu.error;
  if (look.error) throw look.error;
  const s = look.data as Partial<MenuStyle> | null;
  const style: MenuStyle | null = s && {
    logo_url: s.logo_url ?? null,
    cover_url: s.cover_url ?? null,
    theme: s.theme === "dark" ? "dark" : "light",
    accent: validHex(s.accent) ?? DEFAULT_STYLE.accent,
    heading_font: safeFont(s.heading_font, DEFAULT_STYLE.heading_font),
    body_font: safeFont(s.body_font, DEFAULT_STYLE.body_font),
  };
  return {
    v,
    items: (menu.data ?? []) as unknown as Item[],
    style,
    price: facts?.prices[v.id] ?? null,
    chain: chain && chain.branches.some((b) => b.id === v.id) ? { brand: chain.brand, count: chain.branches.length } : null,
  };
});

const where = (v: V) => (v.areas ? [v.areas.name, v.areas.city && v.areas.city !== v.areas.name ? v.areas.city : null].filter(Boolean).join(", ") : "Ghana");

/** The name without the area it ends in, which is said beside it: "Flicks & Licks - East Legon" -> "Flicks & Licks". */
function baseName(v: V): string {
  const name = tidyName(v.name);
  const area = v.areas?.name ?? "Accra";
  const tail = [" - ", " – ", " — ", ", ", " · ", " | "].map((s) => `${s}${area}`.toLowerCase()).find((s) => name.toLowerCase().endsWith(s));
  return (tail ? name.slice(0, -tail.length) : name).trim() || name;
}

export async function generateMetadata({ params }: { params: { id: string; slug?: string[] } }): Promise<Metadata> {
  const got = await load(params.id);
  if (!got) return { title: "Menu not found", robots: { index: false } };
  const { v, items, style } = got;
  const prices = items.map((i) => Number(i.price_ghs));
  const range = prices.length ? `, from ${ghs(Math.min(...prices))} to ${ghs(Math.max(...prices))}` : "";
  const latest = newest(items);
  /*
   * What Google shows (owner's Search Console, 19 Nov 2026: shown 97 times
   * for "flicks and licks menu", clicked none). The title said the area
   * twice, "Flicks & Licks - East Legon menu and prices 2026 · East Legon",
   * and the prices came last in the description. Now the branch's area is
   * said once, the month shows the prices are current, and the description
   * opens with them.
   */
  const area = v.areas?.name ?? "Accra";
  const base = baseName(v);
  /*
   * 10 Dec 2026 (Search Console): pages with hundreds of dishes were shown
   * hundreds of times and clicked twice. The title now says how much is on
   * the page and the month and year, and the description names real dishes
   * with their prices.
   */
  const when = latest ? monthYear(latest).replace(/^(\w{3})\w*/, "$1") : null;
  const title = `${base} menu: ${items.length} items with prices, ${area}${when ? ` (${when})` : ""}`;
  const mains = items.filter((i) => i.category === "main");
  const pool = (mains.length >= 3 ? mains : items).slice().sort((a, b) => Number(a.price_ghs) - Number(b.price_ghs));
  const picks: Item[] = [];
  for (const at of [0.25, 0.5, 0.75]) {
    const i = pool[Math.min(pool.length - 1, Math.floor(pool.length * at))];
    if (i && !picks.some((p) => p.name.toLowerCase() === i.name.toLowerCase())) picks.push(i);
  }
  const sample = picks.length ? ` ${picks.map((i) => `${dishName(i.name).slice(0, 40)} ${ghs(Number(i.price_ghs))}`).join(", ")}.` : "";
  const what = FOOD.includes(v.type) ? "dishes and drinks" : "prices";
  const description = `${items.length ? `${items.length} ${what}` : "The full menu"} at ${base}, ${where(v)}${range}.${sample} Updated ${latest ? monthYear(latest) : "recently"}.`;
  const canonical = menuUrl(v.id, v.name, v.areas?.name);
  const image = style?.cover_url ?? v.image_url;
  return {
    title,
    description,
    alternates: { canonical },
    robots: items.length >= MIN_ITEMS ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { siteName: "Duro!", type: "website", title, description, url: canonical, images: [image ?? SHARE_IMAGE] },
    // Safari's own bar opens the place in the app where there is one, and the App Store where there isn't.
    itunes: appBanner(`/v/${v.id}`),
  };
}

export default async function MenuPage({ params }: { params: { id: string; slug?: string[] } }) {
  const got = await load(params.id);
  if (!got) notFound();
  const { v, items, style, chain, price } = got;
  // One address per menu: old or missing words go to the current ones.
  const path = menuPath(v.id, v.name, v.areas?.name);
  if (`/menu/${params.id}/${(params.slug ?? []).join("/")}` !== path) permanentRedirect(path);

  const name = tidyName(v.name);
  const base = baseName(v);
  const cover = style?.cover_url ?? v.image_url;
  const food = FOOD.includes(v.type);
  const chapters = menuSheet(items, v.type);
  const periods = parsePeriods(v.opening_periods);
  const latest = newest(items);
  const store = storeLink("menu_page");
  const c = style ? palette(style) : null;

  // What Google reads: a restaurant with a priced menu (schema.org).
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": v.type === "cafe" ? "CafeOrCoffeeShop" : v.type === "lounge" ? "BarOrPub" : v.type === "restaurant" ? "Restaurant" : "LocalBusiness",
    name,
    url: `${SITE_URL}${path}`,
    ...(cover ? { image: cover } : {}),
    ...(style?.logo_url ? { logo: style.logo_url } : {}),
    ...(v.description ? { description: v.description } : {}),
    address: { "@type": "PostalAddress", addressLocality: v.areas?.name ?? undefined, addressRegion: v.areas?.city ?? undefined, addressCountry: "GH" },
    ...(v.phone ? { telephone: v.phone } : {}),
    ...(v.google_maps_url ? { hasMap: v.google_maps_url } : {}),
    currenciesAccepted: "GHS",
    hasMenu: {
      "@type": "Menu",
      hasMenuSection: chapters.map((s) => ({
        "@type": "MenuSection",
        name: s.title,
        hasMenuItem: s.groups
          .flatMap((g) => g.rows)
          .slice(0, 80)
          .map((r) => ({
            "@type": "MenuItem",
            name: r.name,
            ...(r.note ? { description: r.note } : {}),
            offers: r.prices.map((p) => ({ "@type": "Offer", ...(p.label ? { name: p.label } : {}), price: p.price, priceCurrency: "GHS" })),
          })),
      })),
    },
  };

  const own: CSSProperties | undefined =
    style && c
      ? ({
          "--page": c.bg,
          "--card": c.surface,
          "--ink": c.ink,
          "--soft": c.muted,
          "--faint": c.muted,
          "--line": c.line,
          "--edge": c.line,
          "--accent": c.accent,
          "--on-accent": c.onAccent,
          "--poster": fontStack(style.heading_font),
          "--font-sans": fontStack(style.body_font),
          fontFamily: fontStack(style.body_font),
          colorScheme: style.theme,
        } as CSSProperties)
      : undefined;
  const head = price && "about" in price ? price.about : null;
  const entry = price && "entry" in price ? price.entry : null;

  return (
    <Site
      frame={style ? "quiet" : "full"}
      current="/menus"
      campaign="menu_page"
      className={`s-planbar-room${style ? " s-own" : ""}`}
      style={own}
      brand={
        style ? (
          <span className="s-logo s-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {style.logo_url ? <img src={style.logo_url} alt="" width={40} height={40} /> : null}
            <span className="s-poster">{base}</span>
          </span>
        ) : undefined
      }
    >
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      {style ? <link rel="stylesheet" href={fontsHref([style.heading_font, style.body_font])} /> : null}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <header className={`s-wrap s-spot${cover ? " s-spot-pic" : ""}`}>
        <div className="s-spot-say">
          <h1 className="s-h1">
            {base} {food ? "menu" : "prices"}
          </h1>
          <p className="s-lede">
            {[KIND[v.type], where(v)].filter(Boolean).join(" in ")}
            {head ? (
              <>
                , <span className="s-now">about GHS {head.toLocaleString("en-GH")} a head</span>
              </>
            ) : entry ? (
              <>
                , <span className="s-now">GHS {entry.toLocaleString("en-GH")} to get in</span>
              </>
            ) : null}
          </p>
          {periods ? <OpenNow periods={periods} /> : null}
          <div className="s-acts">
            {v.google_maps_url ? (
              <a href={v.google_maps_url} target="_blank" rel="noopener" className="s-btn s-btn-line s-btn-sm">
                Directions
              </a>
            ) : null}
            {v.phone ? (
              <a href={`tel:${v.phone.replace(/\s+/g, "")}`} className="s-btn s-btn-line s-btn-sm">
                Call
              </a>
            ) : null}
            {v.instagram_handle ? (
              <a href={`https://instagram.com/${v.instagram_handle.replace(/^@/, "")}`} target="_blank" rel="noopener" className="s-btn s-btn-line s-btn-sm">
                Instagram
              </a>
            ) : null}
          </div>
          {chain ? (
            <Link href={chainPath(chain.brand)} prefetch={false} className="s-link s-self">
              {chain.count === 2 ? "Both" : `All ${chain.count}`} branches of {chain.brand}
            </Link>
          ) : null}
        </div>
        {cover ? (
          <figure>
            <Pic src={cover} alt={name} sizes="(min-width: 900px) 560px, 100vw" priority />
            {v.image_credit && !style?.cover_url ? <figcaption className="s-credit">{v.image_credit}</figcaption> : null}
          </figure>
        ) : null}
      </header>

      {chapters.length ? (
        <>
          <MenuBar chapters={tabsOf(chapters)} find={linesOn(chapters) > 20} />
          <div className="s-wrap">
            <MenuSheet chapters={chapters} />
            <p className="s-note s-after">
              In cedis, from the place’s own menu{latest ? `, ${monthYear(latest)}` : ""}. Prices can change, so check on the day.{" "}
              <a className="s-link" href={`mailto:hello@duroplans.com?subject=${encodeURIComponent(`A price at ${name}`)}`}>
                Seen a different one?
              </a>
            </p>
          </div>
        </>
      ) : (
        <div className="s-wrap">
          <p className="s-say">We’re still getting this menu. What we know so far is in the app.</p>
        </div>
      )}

      <div className="s-wrap">
        {v.description || periods ? (
          <section className="s-sec s-about">
            <div>
              <h2 className="s-h2">About {base}</h2>
              {v.description ? <p className="s-lede">{v.description}</p> : null}
            </div>
            {periods ? (
              <div>
                <h3 className="s-h3">Hours</h3>
                <Hours week={weekInWords(periods)} />
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="s-sec s-end">
          <h2 className="s-h2">{food ? `Plan the evening round ${base}` : `Plan the day round ${base}`}</h2>
          <p className="s-lede">Say what you want to spend and Duro! picks what comes before and after, what to order and the ride between.</p>
          <StoreBadge href={store} qr />
          <p className="s-note">
            Have Duro! already?{" "}
            <a className="s-link" href={`aduro://venue/${v.id}`}>
              Plan a date here
            </a>
          </p>
        </section>

        <NearbyMenus id={v.id} name={v.name} area={v.areas?.name ?? null} price={head} />
      </div>

      {/* Held at the foot of a phone. */}
      <div className="s-planbar">
        {head ? (
          <span>
            About <Fig price={head} /> a head
          </span>
        ) : null}
        <a href={store} target="_blank" rel="noopener" className="s-btn s-btn-hot">
          {food ? "Plan a night here" : "Plan a day here"}
        </a>
      </div>
    </Site>
  );
}
