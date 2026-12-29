import type { MetadataRoute } from "next";
import { forPage, menusForPage, postList } from "@/lib/listCache";
import { chainPath, chainsOf, menuUrl } from "@/lib/menuPage";
import { newestIssues } from "@/lib/posts";
import { SITE_URL } from "@/lib/site";
import { GUIDES } from "@/lib/guides";

/** For Google: the home page, the blog, and every menu worth a page (menuPage.ts). Made again when a post comes out, and within the hour in any case (postList in listCache.ts); on its own it would be once a day. */
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [menus, posts] = await Promise.all([menusForPage(), forPage(postList(), [])]);
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/support`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/blog`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/menus`, changeFrequency: "daily", priority: 0.8 },
    // Day-trip guides, public since 10 Dec 2026 (guide/[slug]/page.tsx).
    ...Object.keys(GUIDES).map((slug) => ({ url: `${SITE_URL}/guide/${slug}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    // The blog (0116): the newest on each area, place and so on. The earlier ones point to it (blog/[slug]).
    ...newestIssues(posts).map((p) => ({
      url: `${SITE_URL}/blog/${p.slug}`,
      lastModified: new Date(p.at),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    // A brand with several branches has its own page (menuPage.ts, chains).
    ...chainsOf(menus).map((g) => {
      const updated = g.branches.map((b) => b.updated ?? "").sort().pop();
      return { url: `${SITE_URL}${chainPath(g.brand)}`, lastModified: updated ? new Date(updated) : undefined, changeFrequency: "monthly" as const, priority: 0.8 };
    }),
    ...menus.map((m) => ({
      url: menuUrl(m.id, m.name, m.area),
      lastModified: m.updated ? new Date(m.updated) : undefined,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
