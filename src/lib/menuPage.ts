import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "./site";

/**
 * Public menu pages, found by Google (owner, 13 Nov 2026: "let Google find
 * the menus"): /menu/<venue id>/<name-and-area>. The id finds the venue; the
 * words are for people and search, and a page reached by old words opens as
 * well, naming the current ones as its address.
 *
 * A page is listed for Google only when the menu has enough on it to be
 * worth landing on (MIN_ITEMS priced items); thinner ones still open, as
 * noindex, for a QR sticker printed before the menu was in.
 */
export const MIN_ITEMS = 5;

export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

/** "/menu/<id>/ilona-osu": the name, with the area when the name does not already say it. */
export function menuPath(id: string, name: string, area?: string | null): string {
  const words = slugify(name);
  const where = area ? slugify(area) : "";
  return `/menu/${id}/${where && !words.includes(where) ? `${words}-${where}` : words}`;
}

/** "GH₵57.50", for what Google shows; on the page itself a price is a plain figure (components/site/Price.tsx). */
export const ghs = (n: number) => `GH₵${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const monthYear = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
/** When the newest line on a menu was last touched. */
export const newest = (items: { updated_at: string | null }[]) => items.map((i) => i.updated_at).filter(Boolean).sort().pop() ?? null;

export const menuUrl = (id: string, name: string, area?: string | null) => `${SITE_URL}${menuPath(id, name, area)}`;

/**
 * Venues whose menu is worth a page, with the counts that decide it. Reads the
 * whole menu table, so pages ask listCache.ts instead, which keeps the answer.
 * A read that fails throws: a short list looks exactly like a true one.
 */
export async function listedMenus(db: SupabaseClient): Promise<{ id: string; name: string; area: string | null; city: string | null; updated: string | null }[]> {
  const venues: { id: string; name: string; type: string; menu_shared_from: string | null; areas: { name: string; city: string | null } | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("venues").select("id, name, type, menu_shared_from, areas(name, city)").eq("is_active", true).neq("type", "stay").order("id").range(from, from + 999);
    if (error) throw error;
    venues.push(...((data ?? []) as unknown as typeof venues));
    if ((data ?? []).length < 1000) break;
  }
  const counts = new Map<string, { n: number; updated: string | null }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("menu_items").select("venue_id, updated_at").gt("price_ghs", 0).order("id").range(from, from + 999);
    if (error) throw error;
    for (const r of (data ?? []) as { venue_id: string; updated_at: string | null }[]) {
      const c = counts.get(r.venue_id) ?? { n: 0, updated: null };
      c.n++;
      if (r.updated_at && (!c.updated || r.updated_at > c.updated)) c.updated = r.updated_at;
      counts.set(r.venue_id, c);
    }
    if ((data ?? []).length < 1000) break;
  }
  return venues
    .map((v) => ({ v, c: counts.get(v.menu_shared_from || v.id) }))
    .filter((x) => (x.c?.n ?? 0) >= MIN_ITEMS)
    .map(({ v, c }) => ({ id: v.id, name: v.name, area: v.areas?.name ?? null, city: v.areas?.city ?? null, updated: c?.updated ?? null }));
}

/*
 * Chains (owner's Search Console, 10 Dec 2026): "flicks and licks menu" was
 * shown 1,507 times and clicked once, because Google could only offer one
 * branch's page for a search about the brand. A place with two or more
 * listed branches gets one page for the brand, /menus/<brand>, which lists
 * every branch and the menu, and each branch page links to it.
 */

/** "Flicks & Licks - Mile 7" and "Jamestown Coffee Company (AnC Mall)" -> the brand alone. */
export function brandOf(name: string): string {
  return name
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .split(/\s+[-–—|·]\s+/)[0]
    .replace(/\s+/g, " ")
    .trim();
}

export const chainPath = (brand: string) => `/menus/${slugify(brandOf(brand))}`;

type Listed = Awaited<ReturnType<typeof listedMenus>>[number];

/** Brands with two or more listed branches, from listedMenus' result (no extra reads). */
export function chainsOf(menus: Listed[]): { brand: string; slug: string; branches: Listed[] }[] {
  const by = new Map<string, { brand: string; slug: string; branches: Listed[] }>();
  for (const m of menus) {
    const brand = brandOf(m.name);
    const slug = slugify(brand);
    if (!slug) continue;
    const g = by.get(slug) ?? { brand, slug, branches: [] };
    g.branches.push(m);
    by.set(slug, g);
  }
  return [...by.values()].filter((g) => g.branches.length > 1).sort((a, b) => b.branches.length - a.branches.length || a.brand.localeCompare(b.brand));
}

export type Branch = { id: string; name: string; area: string | null; city: string | null; source: string; google_maps_url: string | null; phone: string | null; image_url: string | null };

/**
 * The branches of a brand, from its slug, read straight from the catalogue
 * (a name search, not the whole menu table). Only branches with a menu worth
 * a page count, and a brand needs two of them to be a chain.
 */
export async function loadChain(db: SupabaseClient, slug: string): Promise<{ brand: string; branches: (Branch & { n: number })[] } | null> {
  if (!/^[a-z0-9-]{2,70}$/.test(slug)) return null;
  const pattern = `${slug.replace(/-and-/g, "%").replace(/-/g, "%")}%`;
  const { data, error } = await db
    .from("venues")
    .select("id, name, menu_shared_from, google_maps_url, phone, type, image_url, areas(name, city)")
    .eq("is_active", true)
    .neq("type", "stay")
    .ilike("name", pattern)
    .limit(40);
  if (error) throw error;
  const rows = ((data ?? []) as unknown as { id: string; name: string; menu_shared_from: string | null; google_maps_url: string | null; phone: string | null; image_url: string | null; areas: { name: string; city: string | null } | null }[]).filter(
    (v) => slugify(brandOf(v.name)) === slug,
  );
  if (rows.length < 2) return null;
  const sources = [...new Set(rows.map((v) => v.menu_shared_from || v.id))];
  const counts = await Promise.all(sources.map(async (s) => [s, (await db.from("menu_items").select("id", { count: "exact", head: true }).eq("venue_id", s).gt("price_ghs", 0)).count ?? 0] as const));
  const n = new Map(counts);
  const branches = rows
    .map((v) => ({ id: v.id, name: v.name, area: v.areas?.name ?? null, city: v.areas?.city ?? null, source: v.menu_shared_from || v.id, google_maps_url: v.google_maps_url, phone: v.phone, image_url: v.image_url, n: n.get(v.menu_shared_from || v.id) ?? 0 }))
    .filter((b) => b.n >= MIN_ITEMS)
    .sort((a, b) => (a.area ?? "").localeCompare(b.area ?? "") || a.name.localeCompare(b.name));
  if (branches.length < 2) return null;
  return { brand: brandOf(rows[0].name), branches };
}
