import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/Logo";
import { GUIDES, budgetOf, dayOf, ghsOf, mapsSearch, moneyText, routeOf, type Guide, type GuideStep, type Money } from "@/lib/guides";
import { appBanner, storeLink } from "@/lib/links";
import { SITE_URL } from "@/lib/site";

/*
 * A day-trip guide, open to anyone and to Google (owner, 10 Dec 2026: "do
 * that", making the Togo trip public). Before this it was app-only, like
 * every shared page (owner, 3 Nov). The address is the one the app shares,
 * so a shared link now shows the whole day; on an iPhone with Duro! the
 * universal link still opens the app.
 *
 * The words, prices and photos are the app's own (src/lib/guides.ts is a
 * copy of mobile/src/lib/guides.ts). Static: it changes only with a deploy.
 */
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(GUIDES).map((slug) => ({ slug }));

const url = (g: Guide) => `${SITE_URL}/guide/${g.slug}`;
const cedis = (n: number) => `GHS ${n.toLocaleString("en-US")}`;
const total = (g: Guide, rows: { first: Money | null; again: Money | null }[], col: "first" | "again") =>
  rows.reduce((sum, r) => sum + (r[col] ? ghsOf(r[col]!, g.rate.ghsPerCfa) : 0), 0);

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const g = GUIDES[params.slug];
  if (!g) return { title: "Guide not found", robots: { index: false } };
  const title = `${g.title}: a day trip from Accra to Lomé, Togo, with prices`;
  const description = `${g.teaser}. The sedan from Tudu, the Aflao border and what it costs, a SIM and Gozem, the Palais de Lomé, the Grand Marché and the beach, and the French you'll need. From a trip in December 2026.`;
  return {
    title,
    description,
    alternates: { canonical: url(g) },
    robots: { index: true, follow: true },
    openGraph: { title, description, url: url(g), type: "article", images: [g.hero.uri] },
    itunes: appBanner(`/guide/${g.slug}`),
  };
}

function Photo({ p, alt }: { p: { uri: string; credit: string }; alt: string }) {
  return (
    <figure className="mt-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.uri} alt={alt} loading="lazy" decoding="async" className="aspect-[16/10] w-full rounded-2xl object-cover" />
      <figcaption className="mt-1 text-[11px] text-mutedbrown">{p.credit}</figcaption>
    </figure>
  );
}

function MapLink({ s }: { s: GuideStep }) {
  return s.place ? (
    <a href={mapsSearch(s.place)} target="_blank" rel="noopener" className="text-[14px] font-semibold text-flame hover:underline">
      Open in Google Maps
    </a>
  ) : null;
}

export default function GuidePage({ params }: { params: { slug: string } }) {
  const g = GUIDES[params.slug];
  if (!g) notFound();
  const day = dayOf(g, []);
  const rows = budgetOf(g, []);
  const first = total(g, rows, "first");
  const again = total(g, rows, "again");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: g.title,
    description: g.blurb,
    url: url(g),
    image: g.hero.uri,
    touristType: "Day trip from Accra",
    provider: { "@type": "Organization", name: "Duro!", url: SITE_URL },
    itinerary: {
      "@type": "ItemList",
      itemListElement: day
        .filter((d) => d.step.place)
        .map((d, n) => ({ "@type": "ListItem", position: n + 1, item: { "@type": "TouristAttraction", name: d.step.title, description: d.step.body } })),
    },
  };

  return (
    <main className="mx-auto w-full max-w-[760px] px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Logo size={26} href="/" />

      <section className="relative mt-6 overflow-hidden rounded-[28px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={g.hero.uri} alt="Lomé's beach" fetchPriority="high" className="h-[280px] w-full object-cover sm:h-[380px]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
          <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/85">{g.kicker}</div>
          <h1 className="mt-1 font-display text-[38px] font-extrabold leading-[1.05] text-white sm:text-[52px]">{g.title}</h1>
        </div>
      </section>
      <p className="mt-1 text-[11px] text-mutedbrown">{g.hero.credit}</p>

      <p className="mt-5 text-[18px] leading-relaxed">{g.blurb}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {g.chips.map((c) => (
          <li key={c} className="rounded-full border border-line px-3 py-1 text-[13px] font-semibold">
            {c}
          </li>
        ))}
      </ul>

      <section className="mt-10">
        <h2 className="font-display text-[26px] font-bold">Before you go</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {g.before.map((b) => (
            <li key={b.title} className="rounded-2xl border border-line p-4">
              <div className="text-[16px] font-bold">{b.title}</div>
              <p className="mt-1 text-[15px] leading-relaxed text-mutedbrown">{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-[26px] font-bold">The day</h2>
        <ol className="mt-5">
          {day.map(({ step: s }) => (
            <li key={s.id} className="relative pb-8 pl-8">
              <span className="absolute left-0 top-1.5 h-3.5 w-3.5 rounded-full bg-flame" aria-hidden />
              <span className="absolute bottom-0 left-[6px] top-6 w-px bg-line" aria-hidden />
              <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-mutedbrown">{s.when}</div>
              <h3 className="mt-0.5 text-[20px] font-bold">{s.title}</h3>
              <p className="mt-1.5 text-[16px] leading-relaxed">{s.body}</p>
              {s.cost ? <p className="mt-1.5 text-[15px] font-semibold text-flame">{s.cost}</p> : null}
              {s.tip ? <p className="mt-2 rounded-xl border border-line px-3 py-2 text-[14px] text-mutedbrown">Tip: {s.tip}</p> : null}
              {s.photo ? <Photo p={s.photo} alt={s.title} /> : null}
              <div className="mt-2 flex flex-wrap gap-4">
                <MapLink s={s} />
                {(s.links ?? []).map((l) => (
                  <a key={l.label} href={typeof l.url === "string" ? l.url : l.url.other} target="_blank" rel="noopener" className="text-[14px] font-semibold hover:underline">
                    {l.label}
                  </a>
                ))}
              </div>
            </li>
          ))}
        </ol>
        <a href={routeOf(g, day)} target="_blank" rel="noopener" className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14px] font-bold text-cream">
          The Lomé side of the day in Google Maps
        </a>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-[26px] font-bold">Add to your day</h2>
        <p className="mt-1 text-[15px] text-mutedbrown">Stops we didn&apos;t make ourselves. Their prices come from other visitors, and each says where.</p>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {g.extras.map((x) => (
            <li key={x.id} className="rounded-2xl border border-line p-4">
              <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-mutedbrown">
                {x.when} · adds {x.adds.replace(/^About/, "about")}
              </div>
              <h3 className="mt-0.5 text-[18px] font-bold">{x.title}</h3>
              {x.photo ? <Photo p={x.photo} alt={x.title} /> : null}
              <p className="mt-2 text-[15px] leading-relaxed">{x.body}</p>
              {x.cost ? <p className="mt-1.5 text-[15px] font-semibold text-flame">{x.cost}</p> : null}
              {x.tip ? <p className="mt-2 text-[14px] text-mutedbrown">Tip: {x.tip}</p> : null}
              <p className="mt-2 text-[12px] text-mutedbrown">{x.priceFrom}</p>
              <div className="mt-2">
                <MapLink s={x} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-[26px] font-bold">What it costs</h2>
        <div className="mt-4 overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] uppercase tracking-[0.08em] text-mutedbrown">
                <th className="px-4 py-2 font-bold">
                  <span className="sr-only">Item</span>
                </th>
                <th className="px-4 py-2 font-bold">First trip</th>
                <th className="px-4 py-2 font-bold">After that</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-line">
                  <td className="px-4 py-2">{r.label}</td>
                  <td className="px-4 py-2">{r.first ? moneyText(r.first) : "–"}</td>
                  <td className="px-4 py-2">{r.again ? moneyText(r.again) : "–"}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="px-4 py-2.5">About, in cedis</td>
                <td className="px-4 py-2.5 text-flame">{cedis(first)}</td>
                <td className="px-4 py-2.5 text-flame">{cedis(again)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13px] text-mutedbrown">
          {g.pricesFrom} CFA counted at {g.rate.ghsPerCfa} cedis to the franc, {g.rate.asOf}.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-[26px] font-bold">The French you&apos;ll need</h2>
        {[...g.phrases, { group: `A little ${g.local.language}, spoken on both sides of the border`, items: g.local.items }].map((p) => (
          <div key={p.group} className="mt-5">
            <h3 className="text-[17px] font-bold">{p.group}</h3>
            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
              {p.items.map((i) => (
                <li key={i.text} className="px-4 py-2.5">
                  <div className="text-[16px] font-semibold">{i.text}</div>
                  <div className="text-[13px] text-mutedbrown">
                    Say &ldquo;{i.say}&rdquo;: {i.means}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="mt-12 rounded-[24px] bg-flame p-6 text-white">
        <h2 className="text-[24px] font-bold leading-tight">Take the day with you</h2>
        <p className="mt-2 max-w-[560px] text-[15px] leading-relaxed text-white/90">
          In Duro! you can add the extra stops to your day, watch the costs add up, and show a phrase full screen to whoever you&apos;re talking to.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <a href={`aduro://trip/guide/${g.slug}`} className="inline-flex h-11 items-center justify-center rounded-full bg-white px-5 text-[14px] font-semibold text-flame">
            Open in Duro!
          </a>
          <a href={storeLink("shared_guide")} target="_blank" rel="noopener" className="inline-flex h-11 items-center justify-center rounded-full border border-white/60 px-5 text-[14px] font-semibold">
            Get Duro! free on iPhone
          </a>
        </div>
      </section>

      <details className="mt-10 rounded-2xl border border-line p-4">
        <summary className="cursor-pointer text-[15px] font-semibold">Sources and photo credits</summary>
        <ul className="mt-3 grid gap-2 text-[14px]">
          {g.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener" className="text-flame hover:underline">
                {s.label}
              </a>
            </li>
          ))}
          {[g.hero, ...g.steps.map((s) => s.photo), ...g.extras.map((x) => x.photo)]
            .filter((p): p is NonNullable<typeof p> => !!p)
            .map((p) => (
              <li key={p.uri} className="text-mutedbrown">
                {p.credit}
              </li>
            ))}
        </ul>
      </details>

      <footer className="mt-10 border-t border-line pt-4 text-[13px] text-mutedbrown">
        A guide by{" "}
        <Link href="/" className="text-flame">
          Duro!
        </Link>
        , from a trip in December 2026. Prices change, so check on the day. See also{" "}
        <Link href="/blog" className="text-flame">
          where to go in Accra
        </Link>
        .
      </footer>
    </main>
  );
}
