import type { Metadata } from "next";
import { MenuIndex, type MenuSection } from "@/components/site/MenuIndex";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { forPage, menusForPage, placeFacts } from "@/lib/listCache";
import { storeLink } from "@/lib/links";
import type { ListPrice } from "@/lib/listFacts";
import { chainPath, chainsOf, menuPath, slugify } from "@/lib/menuPage";
import { SITE_URL } from "@/lib/site";
import { tidyName } from "@/lib/tidyName";

/*
 * Every menu page, by area (owner's Search Console, 19 Nov 2026): nothing
 * on the site linked to the menu pages, so Google knew them only from the
 * sitemap and had 21 waiting. Linked from the home page and the blog, this
 * gives Google and people a way in to each. Rebuilt once a day.
 *
 * Set as a menu of the city itself: each place, dots, and what it costs a
 * head, which is the same figure the app's own list and Durobot give.
 */
export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Menus and prices in Accra, by area | Duro!",
  description: "The menus and prices of restaurants, cafés and bars across Accra, area by area, kept up to date by Duro!.",
  alternates: { canonical: `${SITE_URL}/menus` },
};

/** What a head costs there: the figure on its own, 0 for free, nothing when we can't say. */
const aHead = (p: ListPrice | undefined) => (!p ? null : "about" in p ? p.about : "entry" in p ? p.entry : "free" in p ? 0 : null);

/** "Snowman - Osu" is only Snowman in the list of Osu. */
function nameIn(raw: string, area: string | null, town: string | null): string {
  const name = tidyName(raw);
  const [, brand, branch] = name.match(/^(.+?)\s+[-–]\s+([^-–]+)$/) ?? [];
  const said = (branch ?? "").toLowerCase();
  return brand && [area, town].some((at) => at && at.toLowerCase().startsWith(said)) ? brand : name;
}

export default async function MenusPage() {
  const [menus, facts] = await Promise.all([menusForPage(), forPage(placeFacts(), null)]);
  // Accra by its areas; every other town is one section, because most have a handful.
  const by = new Map<string, MenuSection>();
  for (const m of menus) {
    const town = m.city && m.city !== "Accra" ? m.city : null;
    const name = town ?? m.area ?? "Elsewhere";
    const s = by.get(name) ?? { id: slugify(name), name, places: [] };
    s.places.push({ href: menuPath(m.id, m.name, m.area), name: nameIn(m.name, m.area, town), area: m.area ?? "", town: town ?? "", price: aHead(facts?.prices[m.id]), serves: facts?.menu[m.id] ?? "" });
    by.set(name, s);
  }
  const towns = new Set(menus.map((m) => m.city).filter((c) => c && c !== "Accra"));
  const sections = [...by.values()].sort((a, b) => Number(towns.has(a.name)) - Number(towns.has(b.name)) || b.places.length - a.places.length || a.name.localeCompare(b.name));
  for (const s of sections) s.places.sort((a, b) => a.name.localeCompare(b.name));
  const chains = chainsOf(menus).map((g) => ({ href: chainPath(g.brand), name: g.brand, branches: g.branches.length }));

  return (
    <Site current="/menus" campaign="shared_place">
      <div className="s-wrap">
        <header className="s-top">
          <h1 className="s-h1">Menus and prices in Accra</h1>
          <p className="s-lede">
            {menus.length ? `${menus.length} places with their whole menu, dish by dish` : "Places with their whole menu, dish by dish"}. The figure beside each is about what it costs a head, in cedis.
          </p>
        </header>
        <MenuIndex sections={sections} chains={chains} />
        <section className="s-sec s-end">
          <h2 className="s-h2">Found one? Plan the evening round it</h2>
          <StoreBadge href={storeLink("shared_place")} qr />
        </section>
      </div>
    </Site>
  );
}
