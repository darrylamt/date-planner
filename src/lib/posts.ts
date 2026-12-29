import type { SupabaseClient } from "@supabase/supabase-js";
import type { Sky } from "./sky";

/**
 * Reading a blog post for the page (owner, 28 Dec 2026: every public page
 * redesigned). The daily job (blog.ts) puts a place's facts on one line,
 * "Osu · Two mains from about GHS 150 · Burger GHS 60, Half Chicken GHS 80";
 * here that line is taken apart again, so the dishes can be set as a menu
 * sets them. Every figure on the line comes out somewhere: anything this does
 * not recognise is shown as it was written.
 */
export interface PostFacts {
  /** "Osu", "Two mains from about GHS 150", "Fri, 10pm". */
  said: string[];
  /** A dated event: its first day, as a calendar date. */
  day: string | null;
  /** What it costs to get in. */
  price: number | null;
  dishes: { name: string; price: number }[];
}

const amount = (s: string) => Number(s.replace(/,/g, ""));
const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

export function postFacts(line: string | null | undefined): PostFacts {
  const out: PostFacts = { said: [], day: null, price: null, dishes: [] };
  for (const part of (line ?? "").split(" · ").map((p) => p.trim()).filter(Boolean)) {
    const dates = /^(\d{4}-\d{2}-\d{2})(?: to (\d{4}-\d{2}-\d{2}))?$/.exec(part);
    if (dates) {
      out.day = dates[1];
      if (dates[2]) out.said.push(`until ${longDay(dates[2])}`);
      continue;
    }
    if (/^free$/i.test(part)) {
      out.price = 0;
      continue;
    }
    const entry = /^GHS ([\d,]+(?:\.\d+)?)(?: a person)?$/.exec(part);
    if (entry) {
      out.price = amount(entry[1]);
      continue;
    }
    // "Burger GHS 60, Half Chicken GHS 80": a comma only ends a dish when a price came just before it.
    const dishes = part.split(/(?<=GHS [\d,.]*\d),\s+/).map((d) => /^(.+?) GHS ([\d,]+(?:\.\d+)?)$/.exec(d));
    if (!/\b(from|about)\b[^,]*GHS/i.test(part) && dishes.every(Boolean)) out.dishes.push(...dishes.map((d) => ({ name: d![1], price: amount(d![2]) })));
    else out.said.push(part);
  }
  return out;
}

/** "Date night in Osu: 6 places for dinner for two" -> ["Date night in Osu", "6 places for dinner for two"], each on a line of its own. */
export function titleParts(title: string): [main: string, rest: string | null] {
  const i = title.indexOf(": ");
  return i > 0 ? [title.slice(0, i), title[i + 2].toUpperCase() + title.slice(i + 3)] : [title, null];
}

/** What tells one issue of a series from another: the area, or the place a spotlight is on. Null for what's on, which only has a date. */
export function issueOf(title: string): string | null {
  const [main] = titleParts(title);
  return /^(?:Date night|Cheap eats|Cafés) in (.+)$/i.exec(main)?.[1] ?? (/ the menu\b/i.test(title) || /: the menu/i.test(title) ? main.split(",")[0] : null);
}

export const postDay = (iso: string, long = true) =>
  new Date(iso).toLocaleDateString("en-GB", long ? { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });

/** The hour each kind of post belongs to, and so the sky it wears (sky.ts): coffee in the morning, dinner at eight. */
const SKIES: Record<string, Sky> = { cafes: "morning", "cheap-eats": "midday", spotlight: "sunset", "date-night": "evening", weekend: "night", "coming-up": "night" };
export const postSky = (kind: string): Sky => SKIES[kind] ?? "evening";

export interface PostCard {
  slug: string;
  kind: string;
  title: string;
  /** When it came out. */
  at: string;
  /** Its picture, then the next two on it, for when the first is already on the page. */
  pics: string[];
}

/** Every published post, newest first, with no more of each than a list needs: the pictures are picked out of the body by the database, so the body itself is never sent. */
export async function listPosts(db: SupabaseClient): Promise<PostCard[]> {
  const { data, error } = await db
    .from("blog_posts")
    .select("slug, kind, title, hero_image, published_at, second:body->items->1->>image, third:body->items->2->>image")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  type Row = { slug: string; kind: string; title: string; hero_image: string | null; published_at: string; second: string | null; third: string | null };
  return ((data ?? []) as unknown as Row[]).map((p) => ({
    slug: p.slug,
    kind: p.kind,
    title: p.title,
    at: p.published_at,
    pics: [p.hero_image, p.second, p.third].filter((x): x is string => Boolean(x)),
  }));
}

/** Which posts are issues of the same thing: "Date night in Osu" on five Tuesdays. */
export const seriesOf = (p: Pick<PostCard, "kind" | "title">) => `${p.kind}:${issueOf(p.title) ?? ""}`;

/** The newest issue of the same thing, when there is one newer than this. */
export const newerIssue = (p: Pick<PostCard, "kind" | "title" | "at">, all: PostCard[]) => all.find((x) => x.at > p.at && seriesOf(x) === seriesOf(p));

/**
 * The newest issue of each, which is the one for Google (owner, 29 Dec 2026):
 * it had eight of "Date night in Osu" to choose from, on the same six places.
 * The sitemap lists only these, and an earlier issue names its newest as the
 * page to show instead of itself.
 */
export function newestIssues(all: PostCard[]): PostCard[] {
  const series = new Set<string>();
  return all.filter((p) => !series.has(seriesOf(p)) && series.add(seriesOf(p)));
}

/** A weekend post is over with its Sunday, and one of what is coming up with its four weeks. */
export function isOver(p: Pick<PostCard, "kind" | "at">, now = new Date()): boolean {
  const from = new Date(`${p.at.slice(0, 10)}T00:00:00Z`);
  if (p.kind === "weekend") from.setUTCDate(from.getUTCDate() + ((7 - from.getUTCDay()) % 7) + 1);
  else if (p.kind === "coming-up") from.setUTCDate(from.getUTCDate() + 28);
  else return false;
  return now >= from;
}

/**
 * The newest issue of each series, and everything else as the archive. No
 * picture stands twice among the first: a café is in the cheap eats and in the
 * cafés, and the second to use it takes its next one.
 */
export function shelves(posts: PostCard[], now = new Date()): { now: (PostCard & { pic: string | null })[]; earlier: PostCard[] } {
  const series = new Set<string>();
  const used = new Set<string>();
  const first: (PostCard & { pic: string | null })[] = [];
  const earlier: PostCard[] = [];
  for (const p of posts) {
    if (series.has(seriesOf(p)) || isOver(p, now)) {
      earlier.push(p);
      continue;
    }
    series.add(seriesOf(p));
    const pic = p.pics.find((x) => !used.has(x)) ?? null;
    if (pic) used.add(pic);
    first.push({ ...p, pic });
  }
  return { now: first, earlier };
}
