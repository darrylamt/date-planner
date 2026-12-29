import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Pic } from "@/components/site/Pic";
import { PostCards } from "@/components/site/PostCards";
import { Fig, PriceRow } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import type { BlogBody, BlogItem } from "@/lib/blog";
import { storeLink } from "@/lib/links";
import { POSTS, postList } from "@/lib/listCache";
import { isOver, newerIssue, postDay, postFacts, postSky, seriesOf, shelves, titleParts, type PostCard } from "@/lib/posts";
import { SHARE_IMAGE, SITE_URL } from "@/lib/site";
import { createCatalogClient } from "@/lib/supabase/server";

/*
 * One blog post (0116). The names, areas, prices and links on it are put in
 * by our code from the catalogue; the sentences around them are Gemini's,
 * written from those facts only (src/lib/blog.ts). The dishes are taken back
 * out of the line of facts and set as a menu sets them (lib/posts.ts).
 */
export const revalidate = 3600;
/** None made in advance, each kept from its first visit (app/menu/[id] says why the line is needed). A new post renews them all (revalidateTag in api/cron/blog). */
export const generateStaticParams = () => [];

type Post = { slug: string; kind: string; title: string; description: string; body: BlogBody; hero_image: string | null; published_at: string; status: string };

/** Tagged like the list: an address opened before its post came out is kept as "not found", and has to be read again when it does. */
const load = cache(async (slug: string): Promise<Post | null> => {
  const { data, error } = await createCatalogClient(false, POSTS).from("blog_posts").select("slug, kind, title, description, body, hero_image, published_at, status").eq("slug", slug).maybeSingle();
  if (error) throw error;
  const p = data as Post | null;
  return p && p.status === "published" ? p : null;
});
/** The others only add to this one: without them the post still stands. */
const others = cache(() => postList().catch(() => [] as PostCard[]));
const newerThan = async (p: Post) => newerIssue({ kind: p.kind, title: p.title, at: p.published_at }, await others());
const addressOf = (p: { slug: string }) => `${SITE_URL}/blog/${p.slug}`;

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const p = await load(params.slug);
  if (!p) return { title: "Duro! blog" };
  // Every post of a kind had the same sentence (Search Console, 10 Dec 2026): name the places in this one.
  // A spotlight's headings are its menu sections ("Mains"), so it keeps its own sentence.
  const names = (p.slug.startsWith("spotlight-") ? [] : p.body?.items ?? []).map((i) => i.heading.trim()).filter(Boolean).slice(0, 4);
  const description = names.length ? `${p.description} ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}.` : p.description;
  return {
    title: p.title,
    description,
    // Google is pointed from an earlier issue to the newest (lib/posts.ts). Sent to a friend, a link still shows the post it is to.
    alternates: { canonical: addressOf((await newerThan(p)) ?? p) },
    openGraph: { siteName: "Duro!", title: p.title, description, url: addressOf(p), type: "article", publishedTime: p.published_at, images: [p.hero_image ?? SHARE_IMAGE] },
  };
}

const shortDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return { name: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }), date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) };
};
/** An event's last day: "2026-12-25 to 2026-12-27" is on until the 27th. */
const lastDay = (it: BlogItem) => it.facts.match(/\d{4}-\d{2}-\d{2}/g)?.slice(0, 2).at(-1) ?? "";
const joined = (said: string[]) => said.map((s, i) => (i && /^(Two|Any)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)).join(", ");

export default async function BlogPost({ params }: { params: { slug: string } }) {
  const p = await load(params.slug);
  if (!p) notFound();
  const { body } = p;
  const [main, rest] = titleParts(p.title);
  const all = await others();
  const newer = await newerThan(p);
  const more = shelves(all.filter((x) => seriesOf(x) !== seriesOf(p) && x.pics.length)).now.filter((x) => x.pic);
  // A spotlight is one place: its menu is linked once, at the end, not under every part of it.
  const one = body.items.length > 1 && body.items.every((i) => i.link && i.link === body.items[0].link) ? body.items[0].link : null;
  const dated = body.items.every((i) => postFacts(i.facts).day);
  // What has been is only named, at the end; when all of it has, the post stays as it was written.
  const today = new Date().toISOString().slice(0, 10); // Accra keeps UTC all year
  const gone = dated ? body.items.filter((i) => lastDay(i) < today) : [];
  const ahead = gone.length < body.items.length ? body.items.filter((i) => !gone.includes(i)) : body.items;
  const over = isOver({ kind: p.kind, at: p.published_at }) || (dated && gone.length === body.items.length);
  const instead = newer ?? (over ? all.find((x) => x.kind === "coming-up" && !isOver(x)) : undefined);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    description: p.description,
    datePublished: p.published_at,
    ...(p.hero_image ? { image: p.hero_image } : {}),
    author: { "@type": "Organization", name: "Duro!", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Duro!", url: SITE_URL },
    mainEntityOfPage: addressOf(newer ?? p),
  };

  return (
    <Site current="/blog" campaign="blog">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <article className="s-wrap">
        <header className={`s-mast s-sky s-sky-${postSky(p.kind)}`}>
          <h1 className="s-h1">
            {main}
            <span className="s-vh">: </span>
            {rest ? <small>{rest}</small> : null}
          </h1>
          <p>
            <time dateTime={p.published_at.slice(0, 10)}>{postDay(p.published_at)}</time>
            {over ? ". This has passed" : ""}
            {instead ? (
              <>
                {". "}
                <Link href={`/blog/${instead.slug}`} prefetch={false}>
                  {instead === newer ? `See the newest, from ${postDay(newer.at, false)}` : "See what’s coming up"}
                </Link>
              </>
            ) : null}
          </p>
        </header>
        <p className="s-lede s-intro">{body.intro}</p>

        {dated ? (
          <>
            <ul className="s-list s-dated">
              {ahead.map((it, i) => (
                <Dated key={i} it={it} />
              ))}
            </ul>
            {ahead !== body.items && gone.length ? (
              <section className="s-gone">
                <h2 className="s-h3">Been and gone</h2>
                <ul>
                  {gone.map((it, i) => (
                    <PriceRow as="li" key={i} fig={<time className="s-note" dateTime={postFacts(it.facts).day!}>{shortDay(postFacts(it.facts).day!).date}</time>}>
                      {it.heading}
                    </PriceRow>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : one ? (
          <Spotlight items={body.items} link={one} place={main.split(",")[0]} />
        ) : (
          <ul className="s-stops">
            {body.items.map((it, i) => (
              <Stop key={i} it={it} first={i === 0} />
            ))}
          </ul>
        )}

        <p className="s-note s-after">
          In cedis, from {dated ? "each event’s own listing" : "each place’s own menu"}. Prices can change.{" "}
          <a className="s-link" href={`mailto:hello@duroplans.com?subject=${encodeURIComponent(`A price in ${main}`)}`}>
            Seen a different one?
          </a>
        </p>
      </article>

      <div className="s-wrap">
        <section className="s-sec s-end">
          <h2 className="s-h2">Make a night of it</h2>
          <p className="s-lede">{body.outro}</p>
          <StoreBadge href={storeLink("blog")} qr />
        </section>
        {more.length ? (
          <section className="s-sec">
            <h2 className="s-h2" style={{ marginBottom: 26 }}>
              More places to go
            </h2>
            <PostCards posts={more.slice(0, 3)} />
          </section>
        ) : null}
      </div>
    </Site>
  );
}

/** One place: its picture, what it is, and what people order there with its price. */
function Stop({ it, first }: { it: BlogItem; first: boolean }) {
  const f = postFacts(it.facts);
  // An event's picture is its flyer, which is tall and has words on it.
  const flyer = !it.link && !it.venue_id;
  return (
    <li className={`s-stop${flyer ? " s-stop-flyer" : ""}`}>
      {it.image ? <Pic src={it.image} alt={it.heading} sizes={flyer ? "(min-width: 800px) 360px, 80vw" : "(min-width: 800px) 540px, 100vw"} priority={first} /> : null}
      <div>
        <h2>
          {it.link ? (
            <Link href={it.link} prefetch={false}>
              {it.heading}
            </Link>
          ) : (
            it.heading
          )}
        </h2>
        {f.said.length ? <p className="s-stop-at">{joined(f.said)}</p> : null}
        <p>{it.text}</p>
        {f.dishes.length || f.price != null ? (
          <ul className="s-stop-rows">
            {f.dishes.map((d) => (
              <PriceRow as="li" key={d.name} price={d.price}>
                {d.name}
              </PriceRow>
            ))}
            {f.price != null ? (
              <PriceRow as="li" fig={<Fig price={f.price} />}>
                To get in
              </PriceRow>
            ) : null}
          </ul>
        ) : null}
        {it.link ? (
          <p>
            <Link href={it.link} prefetch={false} className="s-link">
              The whole menu<span className="s-vh"> at {it.heading}</span>
            </Link>
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** Something on a day: the day large, then what it is and what it costs to get in. */
function Dated({ it }: { it: BlogItem }) {
  const f = postFacts(it.facts);
  const d = shortDay(f.day!);
  return (
    <li>
      <div>
        <time dateTime={f.day!} className="s-poster s-list-day">
          <small>{d.name}</small>
          {d.date}
        </time>
        <div>
          <PriceRow price={f.price}>
            <h2 className="s-list-name">{it.heading}</h2>
          </PriceRow>
          {f.said.length ? <p className="s-note">{joined(f.said)}</p> : null}
          <p className="s-soft">{it.text}</p>
        </div>
      </div>
    </li>
  );
}

/** One place and the parts of its menu, two abreast on a computer. */
function Spotlight({ items, link, place }: { items: BlogItem[]; link: string; place: string }) {
  const [about, ...parts] = items;
  const f = postFacts(about.facts);
  return (
    <>
      <div className="s-stop">
        {about.image ? <Pic src={about.image} alt={place} sizes="(min-width: 800px) 540px, 100vw" priority /> : null}
        <div>
          <h2>{about.heading}</h2>
          {f.said.length ? <p className="s-stop-at">{joined(f.said)}</p> : null}
          <p>{about.text}</p>
          <p>
            <Link href={link} prefetch={false} className="s-btn">
              The whole menu<span className="s-vh"> at {place}</span>
            </Link>
          </p>
        </div>
      </div>
      <ul className="s-parts">
        {parts.map((it) => (
          <li key={it.heading}>
            <h2 className="s-h3">{it.heading}</h2>
            <p className="s-soft">{it.text}</p>
            <ul className="s-stop-rows">
              {postFacts(it.facts).dishes.map((d) => (
                <PriceRow as="li" key={d.name} price={d.price}>
                  {d.name}
                </PriceRow>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
