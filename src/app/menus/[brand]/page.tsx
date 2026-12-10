import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/Logo";
import { createCatalogClient } from "@/lib/supabase/server";
import { storeLink } from "@/lib/links";
import { chainPath, loadChain, menuPath, menuUrl } from "@/lib/menuPage";
import { tidyName } from "@/lib/nudges";
import { SITE_URL } from "@/lib/site";

/*
 * One page for a brand with several branches (menuPage.ts, chains): every
 * branch with its area, map and own menu page, and the menu itself. Built
 * once a day like the branch pages.
 */
export const revalidate = 86400;
export const dynamicParams = true;

type Item = { name: string; category: string; price_ghs: number; notes: string | null; updated_at: string | null };

const SECTION: Record<string, string> = { starter: "Starters", main: "Mains", dessert: "Desserts", drink: "Drinks", activity: "Activities", other: "More" };
const ORDER = ["starter", "main", "dessert", "drink", "activity", "other"];
const ghs = (n: number) => `GH₵${Number.isInteger(n) ? n : n.toFixed(2)}`;
const monthYear = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dishName = (n: string) => (n.length > 3 && n === n.toUpperCase() && /[A-Z]/.test(n) ? n.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_m, a, b) => a + b.toUpperCase()) : n);
/** "Flicks & Licks - Mile 7" -> "Mile 7"; a branch named only by the brand -> its area. */
const branchLabel = (name: string, brand: string, area: string | null) => tidyName(name).slice(brand.length).replace(/^\s*[-–—|·]\s*/, "").trim() || area || "Main branch";

async function load(slug: string) {
  const db = createCatalogClient();
  const chain = await loadChain(db, slug);
  if (!chain) return null;
  // The menu most branches use; when they all differ, the longest.
  const uses = new Map<string, number>();
  for (const b of chain.branches) uses.set(b.source, (uses.get(b.source) ?? 0) + 1);
  const source = chain.branches
    .map((b) => b.source)
    .sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || (chain.branches.find((x) => x.source === b)?.n ?? 0) - (chain.branches.find((x) => x.source === a)?.n ?? 0))[0];
  const { data } = await db.from("menu_items").select("name, category, price_ghs, notes, updated_at").eq("venue_id", source).gt("price_ghs", 0).order("category").order("price_ghs").limit(600);
  const items = (data ?? []) as Item[];
  const shared = uses.size === 1;
  const from = chain.branches.find((b) => b.source === source)!;
  return { ...chain, items, shared, from };
}

export async function generateMetadata({ params }: { params: { brand: string } }): Promise<Metadata> {
  const got = await load(params.brand);
  if (!got) return { title: "Menu not found", robots: { index: false } };
  const { brand, branches, items } = got;
  const prices = items.map((i) => Number(i.price_ghs));
  const latest = items.map((i) => i.updated_at).filter(Boolean).sort().pop();
  const areas = [...new Set(branches.map((b) => b.area).filter(Boolean))] as string[];
  const title = `${brand} menu and prices: ${branches.length === 2 ? "both" : `all ${branches.length}`} branches${latest ? ` (${monthYear(latest)})` : ""}`;
  const description = `${brand} in ${areas.join(", ").replace(/, ([^,]*)$/, " and $1")}. ${items.length} dishes and drinks${prices.length ? ` from ${ghs(Math.min(...prices))} to ${ghs(Math.max(...prices))}` : ""}, with directions to every branch. Updated ${latest ? monthYear(latest) : "recently"}.`;
  const canonical = `${SITE_URL}${chainPath(brand)}`;
  return { title, description, alternates: { canonical }, robots: { index: true, follow: true }, openGraph: { title, description, url: canonical } };
}

export default async function ChainPage({ params }: { params: { brand: string } }) {
  const got = await load(params.brand);
  if (!got) notFound();
  const { brand, branches, items, shared, from } = got;
  const latest = items.map((i) => i.updated_at).filter(Boolean).sort().pop();
  const sections = ORDER.map((cat) => ({ cat, items: items.filter((i) => (ORDER.includes(i.category) ? i.category : "other") === cat) })).filter((s) => s.items.length);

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
    <main className="mx-auto w-full max-w-[860px] px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Logo size={26} href="/" />
      <nav className="mt-6 text-[13px] text-mutedbrown">
        <Link href="/menus" className="hover:text-flame hover:underline">
          Menus in Accra
        </Link>{" "}
        / {brand}
      </nav>
      <h1 className="mt-3 font-display text-[34px] font-bold leading-tight">{brand} menu and prices</h1>
      <p className="mt-2 text-body text-mutedbrown">
        {branches.length} branches. {shared ? "The same menu at every one." : `The menu below is ${branchLabel(from.name, brand, from.area)}'s; each branch's own page has its menu.`}
        {latest ? ` Prices as of ${monthYear(latest)}.` : ""}
      </p>

      <section className="mt-8">
        <h2 className="text-[20px] font-bold">Branches</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {branches.map((b) => (
            <li key={b.id} className="rounded-2xl border border-line p-4">
              <div className="text-[16px] font-semibold">{branchLabel(b.name, brand, b.area)}</div>
              <div className="text-[13px] text-mutedbrown">{[b.area, b.city && b.city !== b.area ? b.city : null].filter(Boolean).join(", ")}</div>
              <div className="mt-3 flex flex-wrap gap-3 text-[14px] font-semibold">
                <Link href={menuPath(b.id, b.name, b.area)} className="text-flame hover:underline">
                  This branch&apos;s menu
                </Link>
                {b.google_maps_url ? (
                  <a href={b.google_maps_url} target="_blank" rel="noopener" className="hover:underline">
                    Directions
                  </a>
                ) : null}
                {b.phone ? (
                  <a href={`tel:${b.phone.replace(/\s+/g, "")}`} className="hover:underline">
                    Call
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {sections.map((s) => (
        <section key={s.cat} className="mt-10">
          <h2 className="text-[22px] font-bold">
            {SECTION[s.cat]} <span className="text-[14px] font-medium text-mutedbrown">{s.items.length}</span>
          </h2>
          <ul className="mt-3 divide-y divide-line">
            {s.items.map((i, n) => (
              <li key={`${i.name}-${n}`} className="flex items-baseline justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <div className="text-[15px] font-medium">{dishName(i.name)}</div>
                  {i.notes ? <div className="line-clamp-2 text-[13px] text-mutedbrown">{i.notes}</div> : null}
                </div>
                <div className="shrink-0 text-[15px] font-bold text-flame">{ghs(Number(i.price_ghs))}</div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-6 text-[12px] text-mutedbrown">Read from the venue&apos;s own menu. Prices can change, so check on the day.</p>

      <section className="mt-10 rounded-[24px] bg-flame p-6 text-white">
        <h2 className="text-[24px] font-bold leading-tight">Make a night of it</h2>
        <p className="mt-2 max-w-[560px] text-[15px] leading-relaxed text-white/90">
          Duro! plans the whole evening around the {brand} nearest you: where to go before or after, what it all costs and how to get there.
        </p>
        <a href={storeLink("shared_place")} target="_blank" rel="noopener" className="mt-4 inline-flex h-11 items-center rounded-full bg-white px-5 text-[14px] font-semibold text-flame">
          Get Duro! free
        </a>
      </section>
    </main>
  );
}
