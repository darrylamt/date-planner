import type { SupabaseClient } from "@supabase/supabase-js";
import { chainPath, chainsOf, listedMenus, menuUrl } from "./menuPage";
import { SITE_URL } from "./site";

/*
 * IndexNow (owner set up Bing Webmaster Tools, 10 Dec 2026): tells Bing,
 * Yandex, Seznam and Naver the moment a page is new or changed, instead of
 * waiting for them to read the sitemap. Bing's index also feeds ChatGPT
 * search and Copilot. The key is public by design: it is served at
 * /<key>.txt (public/) to prove the site is ours. Google does not use it.
 */
export const INDEXNOW_KEY = "1973b0203e38411be170d5b977fc45dc";

export async function pingIndexNow(urls: string[]): Promise<{ ok: boolean; status: number; sent: number }> {
  const list = [...new Set(urls)].filter((u) => u.startsWith(SITE_URL)).slice(0, 10000);
  if (!list.length) return { ok: true, status: 0, sent: 0 };
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE_URL).host, key: INDEXNOW_KEY, keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`, urlList: list }),
    });
    // 200 and 202 both mean received.
    return { ok: res.status === 200 || res.status === 202, status: res.status, sent: list.length };
  } catch {
    return { ok: false, status: 0, sent: list.length };
  }
}

/** The pages new or changed since `since`: blog posts, menu pages, and the brand pages of changed branches. */
export async function freshUrls(db: SupabaseClient, since: Date): Promise<string[]> {
  const iso = since.toISOString();
  const { data: posts } = await db.from("blog_posts").select("slug").eq("status", "published").gte("published_at", iso).limit(200);
  const menus = await listedMenus(db).catch(() => []);
  const changed = menus.filter((m) => m.updated && m.updated >= iso);
  const ids = new Set(changed.map((m) => m.id));
  const chains = chainsOf(menus).filter((g) => g.branches.some((b) => ids.has(b.id)));
  const urls = [
    ...((posts ?? []) as { slug: string }[]).map((p) => `${SITE_URL}/blog/${p.slug}`),
    ...changed.map((m) => menuUrl(m.id, m.name, m.area)),
    ...chains.map((g) => `${SITE_URL}${chainPath(g.brand)}`),
  ];
  if (posts?.length) urls.push(`${SITE_URL}/blog`);
  if (changed.length) urls.push(`${SITE_URL}/menus`);
  return urls;
}
