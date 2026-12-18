import Link from "next/link";
import { adminDataClient } from "@/lib/adminAuth";
import { weekendCaptions, weekendPicks } from "@/lib/weekendPost";
import { lineup, lineupCaption, lineupSections, rangeLabel } from "@/lib/socialPosts";
import { SCHEDULE_ROWS, THEMES, SIZES, type FlyerFormat, type FlyerSpec, type FlyerTheme } from "@/lib/flyer";
import { flyerParam } from "@/lib/flyerLink";
import { CopyBox } from "@/components/admin/CopyBox";

export const dynamic = "force-dynamic";

/*
 * Admin → Social posts (owner, 15 Nov 2026): what the social media person
 * posts, ready made. The Thursday weekend post, and lineups of what is on
 * over the coming weeks, each with its picture and caption. Anything else
 * they make in the Flyer maker, starting from any of these.
 */
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function SocialPage({ searchParams }: { searchParams: { theme?: string; format?: string } }) {
  const db = await adminDataClient(["social"]);
  const theme = (Object.keys(THEMES) as FlyerTheme[]).find((t) => t === searchParams.theme) ?? "rose";
  const format = (Object.keys(SIZES) as FlyerFormat[]).find((f) => f === searchParams.format) ?? "post";
  const q = (extra: Record<string, string>) => `/admin/social?${new URLSearchParams({ theme, format, ...extra }).toString()}`;

  const { days, picks } = await weekendPicks(db);
  const { whatsapp, instagram } = weekendCaptions(days, picks);

  // The next four weeks, and next month whole.
  const now = new Date();
  const today = iso(now);
  const in4 = iso(new Date(now.getTime() + 27 * 864e5));
  const nm = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const nmEnd = iso(new Date(Date.UTC(nm.getUTCFullYear(), nm.getUTCMonth() + 1, 0)));
  const monthName = MONTH[nm.getUTCMonth()];
  /*
   * Each lineup as a schedule (owner, 18 Dec 2026: ribbons, a date block
   * each), which holds fewer dates than a list; the list of up to 13 stays a
   * link for when more should go on one picture.
   */
  const longMax = format === "story" ? 18 : format === "square" ? 9 : 13;
  const lineups = await Promise.all(
    [
      { key: "next4", title: "Coming up", title2: "in Accra.", from: today, to: in4 },
      { key: "month", title: monthName, title2: "in Accra.", from: iso(nm), to: nmEnd },
    ].map(async (l) => {
      const { items: long, total, top } = await lineup(db, l.from, l.to, longMax);
      // The schedule's dates are the best of the same read: those with a place, a price and a photo first.
      const items = top(SCHEDULE_ROWS[format]);
      const common = { theme, format, eyebrow: rangeLabel(l.from, l.to), title: l.title, title2: l.title2, cta: "Plan it on the Duro! app" };
      const spec: FlyerSpec = { ...common, layout: "schedule", sections: lineupSections(items) };
      const listSpec: FlyerSpec = { ...common, layout: "list", sections: lineupSections(long) };
      return { ...l, items, long, total, d: flyerParam(spec), listD: flyerParam(listSpec), caption: lineupCaption(`${l.title} ${l.title2.replace(/\.$/, "")},`, l.from, l.to, items) };
    })
  );
  // The blog (0116): the newest posts, to share each morning.
  const { data: postRows } = await db.from("blog_posts").select("slug, title, published_at, status").order("published_at", { ascending: false }).limit(7);
  const posts = (postRows ?? []) as { slug: string; title: string; published_at: string; status: string }[];
  const cards = [0, ...picks.map((_, n) => n + 1)];
  const aspect = format === "story" ? "aspect-[9/16]" : format === "square" ? "aspect-square" : "aspect-[4/5]";

  return (
    <div className="max-w-[1100px]">
      <h1>Social posts</h1>
      <p className="mt-1 max-w-[760px] text-[14px] text-mutedbrown">
        Ready to post. Every picture is made from what Duro! holds, so names, dates and prices are right. Tap a picture to download it; copy the caption
        beside it. To change the words or make something else, open it in the{" "}
        <Link href="/admin/social/flyers" className="font-semibold text-flame">
          Flyer maker
        </Link>
        .
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="font-semibold">Colour</span>
        {(Object.keys(THEMES) as FlyerTheme[]).map((t) => (
          <Link key={t} href={q({ theme: t })} className={t === theme ? "btn btnsm" : "btn2 btnsm"}>
            {THEMES[t].label}
          </Link>
        ))}
        <span className="ml-3 font-semibold">Size</span>
        {(Object.keys(SIZES) as FlyerFormat[]).map((f) => (
          <Link key={f} href={q({ format: f })} className={f === format ? "btn btnsm" : "btn2 btnsm"}>
            {SIZES[f].label}
          </Link>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="text-[20px] font-bold">This weekend · post on Thursday</h2>
        <p className="mt-1 text-[13px] text-mutedbrown">
          Instagram: all the pictures as one carousel, with the Instagram caption. WhatsApp Channel: the first picture with the WhatsApp text.
        </p>
        {picks.length ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {cards.map((i) => {
                const src = `/api/weekend-card?i=${i}&theme=${theme}&format=${format}`;
                return (
                  <a key={i} href={src} download={`duro-weekend-${days[0]}-${i}.png`} className="block overflow-hidden rounded-xl ring-1 ring-black/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={i === 0 ? "Cover" : picks[i - 1].title} className={`${aspect} w-full object-cover`} loading="lazy" />
                    <span className="block px-2 py-1.5 text-[12px] font-semibold">{i === 0 ? "Cover" : `${i}. ${picks[i - 1].title}`}</span>
                  </a>
                );
              })}
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <CopyBox title="WhatsApp Channel" text={whatsapp} />
              <CopyBox title="Instagram caption" text={instagram} />
            </div>
          </>
        ) : (
          <div className="card mt-3 p-5 text-[14px]">Nothing listed for this weekend yet.</div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-[20px] font-bold">From the blog · a new post every morning</h2>
        <p className="mt-1 text-[13px] text-mutedbrown">Share the day&apos;s post on the WhatsApp Channel and in Instagram Stories with a link sticker.</p>
        {posts.length ? (
          <div className="mt-3 grid gap-2">
            {posts.map((p) => (
              <div key={p.slug} className="card flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] text-mutedbrown">{new Date(p.published_at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</div>
                  <div className="font-semibold">{p.title}</div>
                </div>
                <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" className="btn2 btnsm">
                  Open
                </a>
              </div>
            ))}
          </div>
        ) : (
          <div className="card mt-3 p-4 text-[14px]">The first post is written at 6am once migration 0116 has run.</div>
        )}
      </section>

      {lineups.map((l) => (
        <section key={l.key} className="mt-10">
          <h2 className="text-[20px] font-bold">
            {l.title} {l.title2.replace(/\.$/, "")} · {rangeLabel(l.from, l.to)}
          </h2>
          <p className="mt-1 text-[13px] text-mutedbrown">
            {l.items.length
              ? `One-off events only, weekly nights left out. ${l.total > l.items.length ? `${l.items.length} of ${l.total} fit on the picture; the ones with a place, a price and a photo come first. The list version holds ${l.long.length}.` : `All ${l.total}.`}`
              : "Nothing one-off listed for these dates yet."}
          </p>
          {l.items.length ? (
            <div className="mt-3 grid gap-4 lg:grid-cols-[320px_1fr]">
              <div>
                <a href={`/api/flyer?d=${l.d}&download=1`} className="block overflow-hidden rounded-xl ring-1 ring-black/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/flyer?d=${l.d}`} alt={`${l.title} ${l.title2}`} className={`${aspect} w-full object-cover`} loading="lazy" />
                </a>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={`/api/flyer?d=${l.d}&download=1`} className="btn btnsm">
                    Download
                  </a>
                  <Link href={`/admin/social/flyers?d=${l.d}`} className="btn2 btnsm">
                    Edit in Flyer maker
                  </Link>
                  {l.total > l.items.length ? (
                    <a href={`/api/flyer?d=${l.listD}`} target="_blank" rel="noopener" className="btn2 btnsm">
                      As a list of {l.long.length}
                    </a>
                  ) : null}
                </div>
              </div>
              <CopyBox title="Caption" text={l.caption} />
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}
