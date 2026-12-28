import type { Metadata } from "next";
import Link from "next/link";
import { GuideBanner } from "@/components/site/GuideBanner";
import { PostCards } from "@/components/site/PostCards";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { storeLink } from "@/lib/links";
import { forPage, postList } from "@/lib/listCache";
import { postDay, shelves, titleParts } from "@/lib/posts";
import { SHARE_IMAGE, SITE_URL } from "@/lib/site";

/*
 * The blog's front page (0116). The daily job writes one post a morning on a
 * topic that comes round again (src/lib/blog.ts), so a plain list of them was
 * the same few titles and the same few photographs, over and over. Now the
 * newest of each stands with its picture, and every earlier issue is one line
 * with its date.
 */
export const revalidate = 3600;

const title = "Duro! blog: where to go in Accra";
const description = "Date night ideas, cheap eats, cafés and what's on in Accra, with real prices from each menu.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/blog` },
  openGraph: { siteName: "Duro!", type: "website", title, description, url: `${SITE_URL}/blog`, images: [SHARE_IMAGE] },
};

export default async function BlogIndex() {
  const { now: newest, earlier: rest } = shelves(await forPage(postList(), []));
  // One large and full rows of three under it; whatever is over goes in the list by date.
  const shown = newest.length > 4 ? 1 + Math.floor((newest.length - 1) / 3) * 3 : newest.length;
  const now = newest.slice(0, shown);
  const earlier = [...newest.slice(shown), ...rest].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Site current="/blog" campaign="blog">
      <div className="s-wrap">
        <header className="s-top">
          <h1 className="s-h1">Where to go in Accra</h1>
          <p className="s-lede">
            With real prices from each menu. Or look through{" "}
            <Link href="/menus" prefetch={false} className="s-link">
              every menu by area
            </Link>
            .
          </p>
        </header>
        {now.length ? <PostCards posts={now} lead /> : <p className="s-lede">The first post is on its way.</p>}

        {earlier.length ? (
          <section className="s-sec">
            <h2 className="s-h2" style={{ marginBottom: 14 }}>
              Earlier
            </h2>
            <ul className="s-cols">
              {earlier.map((p) => (
                <li key={p.slug}>
                  <Link href={`/blog/${p.slug}`} prefetch={false} className="s-row s-place">
                    <span className="s-list-name">{titleParts(p.title)[0]}</span>
                    <span className="s-dots" aria-hidden />
                    <time dateTime={p.at.slice(0, 10)} className="s-fig">
                      {postDay(p.at, false)}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <GuideBanner />

        <section className="s-sec s-end">
          <h2 className="s-h2">Plan a night round one of them</h2>
          <StoreBadge href={storeLink("blog")} qr />
        </section>
      </div>
    </Site>
  );
}
