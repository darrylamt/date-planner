import type { SupabaseClient } from "@supabase/supabase-js";
import { loadEvenings, type Bill } from "./evening";
import { menuPath, MIN_ITEMS } from "./menuPage";

/**
 * What the front page says, read from the catalogue each hour.
 *
 * Every part stands on its own: a read that fails leaves its own section off
 * and the rest of the page as it was. Nothing here is a claim somebody typed.
 */
export type HomePlace = { id: string; name: string; area: string | null; image: string; href: string };
export type HomeEvent = { id: string; title: string; date: string; time: string | null; price: number | null; where: string | null };
export type HomePost = { slug: string; title: string; image: string | null };
export type Home = { bills: Bill[]; prices: number; places: HomePlace[]; events: HomeEvent[]; posts: HomePost[] };

type Place = { id: string; name: string; type: string; image_url: string | null; menu_shared_from: string | null; place_rating: number | null; areas: { name: string } | null };

/** Photographs of places with a menu to read: the week's featured ones first, then the best rated. */
async function loadPlaces(db: SupabaseClient, today: string): Promise<HomePlace[]> {
  const cols = "id, name, type, image_url, menu_shared_from, place_rating, areas(name)";
  const [featured, rated] = await Promise.all([
    db.from("featured_venues").select("venue_id").lte("starts_on", today).gte("ends_on", today).limit(20),
    db
      .from("venues")
      .select(cols)
      .eq("is_active", true)
      .in("type", ["restaurant", "cafe", "lounge", "dessert"])
      .not("image_url", "is", null)
      .gte("place_rating_count", 100)
      .order("place_rating", { ascending: false })
      .limit(16),
  ]);
  const ids = (featured.data ?? []).map((f) => f.venue_id as string);
  const picked = ids.length ? await db.from("venues").select(cols).eq("is_active", true).not("image_url", "is", null).in("id", ids) : { data: [] };
  const seen = new Set<string>();
  const all = ([...(picked.data ?? []), ...(rated.data ?? [])] as unknown as Place[]).filter((v) => v.type !== "activity" && !seen.has(v.id) && seen.add(v.id));
  // Only somewhere with a menu to open. Counted for the few that could be shown, not for the catalogue.
  const counted = await Promise.all(
    all.slice(0, 14).map(async (v) => ({ v, n: (await db.from("menu_items").select("id", { count: "exact", head: true }).eq("venue_id", v.menu_shared_from || v.id).gt("price_ghs", 0)).count ?? 0 })),
  );
  return counted
    .filter((c) => c.n >= MIN_ITEMS)
    .slice(0, 8)
    .map(({ v }) => ({ id: v.id, name: v.name, area: v.areas?.name ?? null, image: v.image_url!, href: menuPath(v.id, v.name, v.areas?.name) }));
}

/**
 * What is coming up, one-offs before regulars (owner: a weekly night never
 * crowds out something that happens once). A regular is a title with more than
 * one date ahead of it; only its next date is shown.
 */
async function loadEvents(db: SupabaseClient, today: string): Promise<HomeEvent[]> {
  const { data } = await db
    .from("events")
    .select("id, title, event_date, start_time, cost_ghs, venue_id, areas(name)")
    .eq("is_active", true)
    .eq("is_activity", false)
    .gte("event_date", today)
    .order("event_date")
    .limit(300);
  type Row = { id: string; title: string; event_date: string; start_time: string | null; cost_ghs: number | null; venue_id: string | null; areas: { name: string } | null };
  const by = new Map<string, Row[]>();
  for (const e of (data ?? []) as unknown as Row[]) {
    const k = e.title.trim().toLowerCase();
    by.set(k, [...(by.get(k) ?? []), e]);
  }
  const once = [...by.values()].filter((g) => g.length === 1).map((g) => g[0]);
  const again = [...by.values()].filter((g) => g.length > 1).map((g) => g[0]);
  const rows = [...once.slice(0, 6), ...again.slice(0, Math.max(0, 6 - once.length))].sort((a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const venues = [...new Set(rows.map((e) => e.venue_id).filter(Boolean))] as string[];
  const names = new Map(venues.length ? ((await db.from("venues").select("id, name").in("id", venues)).data ?? []).map((v) => [v.id as string, v.name as string]) : []);
  return rows.map((e) => ({
    id: e.id,
    title: e.title.trim(),
    date: e.event_date,
    time: e.start_time,
    price: e.cost_ghs,
    where: (e.venue_id && names.get(e.venue_id)) || e.areas?.name || null,
  }));
}

/** The newest post of each kind that isn't a list of events, which stands beside it already; no picture twice. */
async function loadPosts(db: SupabaseClient): Promise<HomePost[]> {
  const { data } = await db.from("blog_posts").select("slug, title, kind, hero_image").eq("status", "published").order("published_at", { ascending: false }).limit(30);
  const seen = new Set<string | null>(["coming-up", "weekend"]);
  return ((data ?? []) as { slug: string; title: string; kind: string; hero_image: string | null }[])
    .filter((p) => !seen.has(p.kind) && !(p.hero_image && seen.has(p.hero_image)) && seen.add(p.kind).add(p.hero_image))
    .slice(0, 4)
    .map((p) => ({ slug: p.slug, title: p.title, image: p.hero_image }));
}

export async function loadHome(db: SupabaseClient): Promise<Home> {
  const today = new Date().toISOString().slice(0, 10); // Accra keeps UTC all year
  const or = async <T>(p: Promise<T>, none: T) => p.catch(() => none);
  const [bills, prices, places, events, posts] = await Promise.all([
    or(loadEvenings(db), [] as Bill[]),
    or(Promise.resolve(db.from("menu_items").select("id", { count: "exact", head: true }).gt("price_ghs", 0)).then((r) => r.count ?? 0), 0),
    or(loadPlaces(db, today), [] as HomePlace[]),
    or(loadEvents(db, today), [] as HomeEvent[]),
    or(loadPosts(db), [] as HomePost[]),
  ]);
  return { bills, prices, places, events, posts };
}
