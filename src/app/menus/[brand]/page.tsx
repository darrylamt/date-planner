import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MenuBar } from "@/components/site/MenuBar";
import { MenuSheet } from "@/components/site/MenuSheet";
import { Pic } from "@/components/site/Pic";
import { Fig } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { storeLink } from "@/lib/links";
import { placeFacts } from "@/lib/listCache";
import { chainPath, ghs, loadChain, menuPath, menuUrl, monthYear, newest } from "@/lib/menuPage";
import { SHEET_COLUMNS, linesOn, menuSheet, tabsOf, type SheetItem } from "@/lib/menuSheet";
import { SHARE_IMAGE, SITE_URL } from "@/lib/site";
import { createCatalogClient } from "@/lib/supabase/server";
import { tidyName } from "@/lib/tidyName";

/*
 * One page for a brand with several branches (menuPage.ts, chains): every
 * branch with its area, map and own menu page, and the menu itself. Built
 * once a day like the branch pages, and made of the same parts.
 */
export const revalidate = 86400;
export const dynamicParams = true;
/** None made in advance, each kept from its first visit (app/menu/[id] says why the line is needed). */
export const generateStaticParams = () => [];

type Item = SheetItem & { updated_at: string | null };

/** "Flicks & Licks - Mile 7" -> "Mile 7"; a branch named only by the brand -> its area. */
const branchLabel = (name: string, brand: string, area: string | null) => tidyName(name).slice(brand.length).replace(/^\s*[-–—|·]\s*/, "").trim() || area || "Main branch";

const load = cache(async (slug: string) => {
  const db = createCatalogClient();
  const chain = await loadChain(db, slug);
  if (!chain) return null;
  // The menu most branches use; when they all differ, the longest.
  const uses = new Map<string, number>();
  for (const b of chain.branches) uses.set(b.source, (uses.get(b.source) ?? 0) + 1);
  const source = chain.branches
    .map((b) => b.source)
    .sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || (chain.branches.find((x) => x.source === b)?.n ?? 0) - (chain.branches.find((x) => x.source === a)?.n ?? 0))[0];
  const [{ data, error }, facts] = await Promise.all([
    db.from("menu_items").select(SHEET_COLUMNS).eq("venue_id", source).gt("price_ghs", 0).order("category").order("price_ghs").limit(600),
    placeFacts().catch(() => null),
  ]);
  if (error) throw error;
  const from = chain.branches.find((b) => b.source === source)!;
  const price = facts?.prices[from.id];
  return { ...chain, items: (data ?? []) as unknown as Item[], shared: uses.size === 1, from, head: price && "about" in price ? price.about : null };
});

export async function generateMetadata({ params }: { params: { brand: string } }): Promise<Metadata> {
  const got = await load(params.brand);
  if (!got) return { title: "Menu not found", robots: { index: false } };
  const { brand, branches, items } = got;
  const prices = items.map((i) => Number(i.price_ghs));
  const latest = newest(items);
  const areas = [...new Set(branches.map((b) => b.area).filter(Boolean))] as string[];
  const title = `${brand} menu and prices: ${branches.length === 2 ? "both" : `all ${branches.length}`} branches${latest ? ` (${monthYear(latest)})` : ""}`;
  const description = `${brand} in ${areas.join(", ").replace(/, ([^,]*)$/, " and $1")}. ${items.length} dishes and drinks${prices.length ? ` from ${ghs(Math.min(...prices))} to ${ghs(Math.max(...prices))}` : ""}, with directions to each branch.${latest ? ` Updated ${monthYear(latest)}.` : ""}`;
  const canonical = `${SITE_URL}${chainPath(brand)}`;
  const image = branches.find((b) => b.image_url)?.image_url;
  return { title, description, alternates: { canonical }, robots: { index: true, follow: true }, openGraph: { siteName: "Duro!", type: "website", title, description, url: canonical, images: [image ?? SHARE_IMAGE] } };
}

export default async function ChainPage({ params }: { params: { brand: string } }) {
  const got = await load(params.brand);
  if (!got) notFound();
  const { brand, branches, items, shared, from, head } = got;
  const latest = newest(items);
  const chapters = menuSheet(items, "restaurant");
  const cover = (from.image_url ? from : branches.find((b) => b.image_url))?.image_url;
  const store = storeLink("menu_page");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${brand} branches`,
    itemListElement: branches.map((b, n) => ({
      "@type": "ListItem",
      position: n + 1,
      item: {
        "@type": "Restaurant",
        name: tidyName(b.name),
        url: menuUrl(b.id, b.name, b.area),
        address: { "@type": "PostalAddress", addressLocality: b.area ?? undefined, addressRegion: b.city ?? undefined, addressCountry: "GH" },
        ...(b.phone ? { telephone: b.phone } : {}),
        ...(b.google_maps_url ? { hasMap: b.google_maps_url } : {}),
        hasMenu: menuUrl(b.id, b.name, b.area),
      },
    })),
  };

  return (
    <Site current="/menus" campaign="menu_page" className="s-planbar-room">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className={`s-wrap s-spot${cover ? " s-spot-pic" : ""}`}>
        <div className="s-spot-say">
          <h1 className="s-h1">{brand} menu</h1>
          <p className="s-lede">
            {branches.length} branches{shared ? " with one menu" : ""}
            {head ? (
              <>
                , <span className="s-now">about GHS {head.toLocaleString("en-GH")} a head</span>
              </>
            ) : null}
          </p>
          <ul className="s-branches">
            {branches.map((b) => {
              const label = branchLabel(b.name, brand, b.area);
              const at = [b.area, b.city && b.city !== b.area ? b.city : null].filter((x) => x && x !== label).join(", ");
              return (
                <li key={b.id}>
                  <Link href={menuPath(b.id, b.name, b.area)} prefetch={false}>
                    <span className="s-list-name">
                      {label}
                      <span className="s-vh"> menu</span>
                    </span>
                    {at ? <span className="s-note"> {at}</span> : null}
                  </Link>
                  {b.google_maps_url ? (
                    <a href={b.google_maps_url} target="_blank" rel="noopener" className="s-btn s-btn-line s-btn-sm">
                      Directions<span className="s-vh"> to {label}</span>
                    </a>
                  ) : null}
                  {b.phone ? (
                    <a href={`tel:${b.phone.replace(/\s+/g, "")}`} className="s-btn s-btn-line s-btn-sm">
                      Call<span className="s-vh"> {label}</span>
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
        {cover ? (
          <figure>
            <Pic src={cover} alt={brand} sizes="(min-width: 900px) 560px, 100vw" priority />
          </figure>
        ) : null}
      </header>

      {chapters.length ? (
        <>
          <MenuBar chapters={tabsOf(chapters)} find={linesOn(chapters) > 20} />
          <div className="s-wrap">
            <MenuSheet chapters={chapters} />
            <p className="s-note s-after">
              {shared ? "" : `This is the menu at ${branchLabel(from.name, brand, from.area)}; the other branches have their own. `}
              In cedis, from the place’s own menu{latest ? `, ${monthYear(latest)}` : ""}. Prices can change, so check on the day.
            </p>
          </div>
        </>
      ) : null}

      <div className="s-wrap">
        <section className="s-sec s-end">
          <h2 className="s-h2">Plan the evening round the nearest one</h2>
          <p className="s-lede">Say what you want to spend and Duro! picks what comes before and after, what to order and the ride between.</p>
          <StoreBadge href={store} qr />
        </section>
      </div>
      <div className="s-planbar">
        {head ? (
          <span>
            About <Fig price={head} /> a head
          </span>
        ) : null}
        <a href={store} target="_blank" rel="noopener" className="s-btn s-btn-hot">
          Plan a night here
        </a>
      </div>
    </Site>
  );
}
