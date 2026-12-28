import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { figure } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { GUIDES, budgetOf, dayOf, ghsOf, mapsSearch, routeOf, type Guide, type GuidePhoto, type GuideStep, type Money } from "@/lib/guides";
import { appBanner, storeLink } from "@/lib/links";
import { SITE_URL } from "@/lib/site";
import type { Sky } from "@/lib/sky";

/*
 * A day-trip guide, open to anyone and to Google (owner, 10 Dec 2026: "do
 * that", making the Togo trip public). Before this it was app-only, like
 * every shared page (owner, 3 Nov). The address is the one the app shares,
 * so a shared link now shows the whole day; on an iPhone with Duro! the
 * universal link still opens the app.
 *
 * The words, prices and photos are the app's own (src/lib/guides.ts is a
 * copy of mobile/src/lib/guides.ts). Static: it changes only with a deploy.
 *
 * The day is one long piece, from dawn at the top to night at the bottom,
 * each step in the sky of its hour, and it ends in what the day costs.
 */
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(GUIDES).map((slug) => ({ slug }));

const url = (g: Guide) => `${SITE_URL}/guide/${g.slug}`;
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
    openGraph: { siteName: "Duro!", title, description, url: url(g), type: "article", images: [g.hero.uri] },
    itunes: appBanner(`/guide/${g.slug}`),
  };
}

/** The hour a step says it is at, as a sky (lib/sky.ts goes by the clock, and a guide mostly says "late afternoon"). */
const skyOf = (when: string): Sky =>
  /early|dawn/i.test(when) ? "dawn" : /late afternoon|sunset/i.test(when) ? "sunset" : /evening|night/i.test(when) ? "evening" : /afternoon/i.test(when) ? "afternoon" : /midday|noon|lunch/i.test(when) ? "midday" : "morning";

/** Wikimedia's own server resizes its pictures, to a few widths only. */
function Photo({ p, alt, sizes }: { p: GuidePhoto; alt: string; sizes: string }) {
  return (
    <figure>
      <div className="s-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.uri} srcSet={[500, 960, 1280].map((w) => `${p.uri.replace("/1280px-", `/${w}px-`)} ${w}w`).join(", ")} sizes={sizes} alt={alt} loading="lazy" decoding="async" />
      </div>
      <figcaption>{p.credit}</figcaption>
    </figure>
  );
}

/** What it takes, under a step or an extra: the cost with its dots, a tip, and where it is. */
function Rest({ s, children }: { s: GuideStep; children?: ReactNode }) {
  const links = [...(s.place ? [{ label: "On the map", href: mapsSearch(s.place) }] : []), ...(s.links ?? []).map((l) => ({ label: l.label, href: typeof l.url === "string" ? l.url : l.url.other }))];
  return (
    <>
      {s.cost ? (
        <p className="s-row s-toll">
          <span>To pay</span>
          <span className="s-dots" aria-hidden />
          <span className="s-fig">{s.cost}</span>
        </p>
      ) : null}
      {s.tip ? (
        <p>
          <strong>Tip:</strong> {s.tip}
        </p>
      ) : null}
      {children}
      {links.length ? (
        <p className="s-ways">
          {links.map((l) => (
            <a key={l.label} href={l.href} target="_blank" rel="noopener" className="s-link">
              {l.label}
              {l.label === "On the map" ? <span className="s-vh">: {s.title}</span> : null}
            </a>
          ))}
        </p>
      ) : null}
    </>
  );
}

export default function GuidePage({ params }: { params: { slug: string } }) {
  const g = GUIDES[params.slug];
  if (!g) notFound();
  const day = dayOf(g, []);
  const rows = budgetOf(g, []);
  const cedis = (m: Money | null) => (m ? ghsOf(m, g.rate.ghsPerCfa) : null);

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
    <Site current={`/guide/${g.slug}`} campaign="shared_guide">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="s-wrap">
        <header>
          <div className="s-banner">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.hero.uri} alt="Lomé’s beach" fetchPriority="high" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <div>
              <h1 className="s-h1">{g.title}</h1>
            </div>
          </div>
          <p className="s-credit">{g.hero.credit}</p>
          <p className="s-lede s-guide-lede">{g.blurb}</p>
          <ul className="s-chips">
            {g.chips.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </header>

        <section className="s-sec">
          <h2 className="s-h2">Before you go</h2>
          <ul className="s-before">
            {g.before.map((b) => (
              <li key={b.title}>
                <h3 className="s-h3">{b.title}</h3>
                <p className="s-soft">{b.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="s-sec">
          <h2 className="s-h2" style={{ marginBottom: 26 }}>
            The day, hour by hour
          </h2>
          <ol className="s-day-long">
            {day.map(({ step: s }) => (
              <li key={s.id} className={`s-leg s-sky s-sky-${skyOf(s.when)}`}>
                <p className="s-leg-when">{s.when}</p>
                <div className="s-leg-say">
                  <h3 className="s-poster">{s.title}</h3>
                  <p>{s.body}</p>
                  <Rest s={s} />
                </div>
                {s.photo ? <Photo p={s.photo} alt={s.title} sizes="(min-width: 1000px) 380px, 100vw" /> : null}
              </li>
            ))}
            <li className="s-leg-sum">
              <h3 className="s-poster">What it comes to</h3>
              <table>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="s-vh">What for</span>
                    </th>
                    <th scope="col">First trip</th>
                    <th scope="col">After that</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const cfa = r.first?.cfa ?? r.again?.cfa;
                    return (
                      <tr key={r.label}>
                        <th scope="row">
                          <span className="s-row">
                            <span>
                              {r.label}
                              {cfa != null ? <small> {r.first?.cfa !== r.again?.cfa && r.again?.cfa != null ? `${figure(cfa)} CFA, then ${figure(r.again.cfa)}` : `${figure(cfa)} CFA`}</small> : null}
                            </span>
                            <span className="s-dots" aria-hidden />
                          </span>
                        </th>
                        <td>{r.first ? figure(cedis(r.first)!) : "–"}</td>
                        <td>{r.again ? figure(cedis(r.again)!) : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="s-poster">
                    <th scope="row">
                      <small>GHS</small> all in
                    </th>
                    <td>{figure(total(g, rows, "first"))}</td>
                    <td>{figure(total(g, rows, "again"))}</td>
                  </tr>
                </tfoot>
              </table>
              <p>
                {g.pricesFrom} CFA counted at {g.rate.ghsPerCfa} cedis to the franc, {g.rate.asOf}.
              </p>
            </li>
          </ol>
          <p className="s-after">
            <a href={routeOf(g, day)} target="_blank" rel="noopener" className="s-btn s-btn-line">
              The Lomé side as one route in Google Maps
            </a>
          </p>
        </section>

        <section className="s-sec">
          <div className="s-sec-top">
            <h2 className="s-h2">Add to your day</h2>
            <p className="s-lede">We didn’t make these stops ourselves. Each says where its price comes from.</p>
          </div>
          <ul className="s-extras">
            {g.extras.map((x) => (
              <li key={x.id}>
                {x.photo ? <Photo p={x.photo} alt={x.title} sizes="(min-width: 760px) 540px, 100vw" /> : null}
                <h3 className="s-h3">{x.title}</h3>
                <p className="s-note">
                  {x.when}, adds {x.adds.replace(/^About/, "about")}
                </p>
                <p>{x.body}</p>
                <Rest s={x}>
                  <p className="s-note">{x.priceFrom}</p>
                </Rest>
              </li>
            ))}
          </ul>
        </section>

        <section className="s-sec">
          <h2 className="s-h2">The French you’ll need</h2>
          <div className="s-talk">
            {[...g.phrases.map((p) => ({ ...p, lang: "fr" })), { group: `A little ${g.local.language}, spoken on both sides of the border`, items: g.local.items, lang: "ee" }].map((p) => (
              <section key={p.group}>
                <h3 className="s-h3">{p.group}</h3>
                <dl>
                  {p.items.map((i) => (
                    <div key={i.text}>
                      <dt>
                        <span lang={p.lang}>{i.text}</span>
                        <small>{i.say}</small>
                      </dt>
                      <dd>{i.means}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </section>

        <section className="s-sec s-end">
          <h2 className="s-h2">Take the day with you</h2>
          <p className="s-lede">In Duro! you can add the extra stops, watch the costs add up, and show a phrase full screen to whoever you’re talking to.</p>
          <StoreBadge href={storeLink("shared_guide")} qr />
          <p>
            Have Duro! already?{" "}
            <a href={`aduro://trip/guide/${g.slug}`} className="s-link">
              Open the day in it
            </a>
          </p>
        </section>

        <details className="s-fold">
          <summary>Sources and photo credits</summary>
          <ul>
            {g.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener" className="s-link">
                  {s.label}
                </a>
              </li>
            ))}
            {[g.hero, ...g.steps.map((s) => s.photo), ...g.extras.map((x) => x.photo)]
              .filter((p): p is GuidePhoto => !!p)
              .map((p) => (
                <li key={p.uri} className="s-note">
                  {p.credit}
                </li>
              ))}
          </ul>
        </details>
      </div>
    </Site>
  );
}
