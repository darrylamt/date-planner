import type { Metadata } from "next";
import Link from "next/link";
import { AuthErrorNotice } from "@/components/AuthErrorNotice";
import { ReturnToApp } from "@/components/ReturnToApp";
import { AppScreen } from "@/components/site/AppScreen";
import { Evenings } from "@/components/site/Evenings";
import { MenuSearch } from "@/components/site/MenuSearch";
import { Pic } from "@/components/site/Pic";
import { Fig } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { FEATURED_GUIDE, guidePath } from "@/lib/guides";
import { loadHome, type HomeEvent } from "@/lib/home";
import { APP_STORE_URL, storeLink } from "@/lib/links";
import { SITE_URL } from "@/lib/site";
import { clock } from "@/lib/sky";
import { createServiceClient } from "@/lib/supabase/server";

/*
 * Rebuilt hourly, so a seasonal logo (see Logo) arrives and leaves on its
 * dates, and the prices, places and events below stay as true as the
 * catalogue is.
 */
export const revalidate = 3600;

const DESCRIPTION = "Dates, birthdays, a night out with friends or a day on your own. Duro! plans it stop by stop from real menus and real prices in Accra and Kumasi.";

export const metadata: Metadata = {
  title: "Duro! · Plan outings in Ghana",
  description: DESCRIPTION,
  alternates: { canonical: SITE_URL },
  itunes: { appId: "6809005685" },
};

const CONTACT = "hello@duroplans.com";

/** Who Duro! is and what the app is, for search and AI answers (schema.org). */
const HOME_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: "Duro!",
      url: SITE_URL,
      logo: `${SITE_URL}/duro-icon.png`,
      email: CONTACT,
      areaServed: { "@type": "Country", name: "Ghana" },
    },
    { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: "Duro!", url: SITE_URL, publisher: { "@id": `${SITE_URL}/#org` } },
    {
      "@type": "MobileApplication",
      name: "Duro!",
      operatingSystem: "iOS",
      applicationCategory: "LifestyleApplication",
      installUrl: APP_STORE_URL,
      downloadUrl: APP_STORE_URL,
      description: "Plans outings in Ghana stop by stop, from real menus and real prices in Accra and Kumasi.",
      offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
      publisher: { "@id": `${SITE_URL}/#org` },
    },
  ],
};

/** What a plan can be for: the questionnaire's own list, as people say it. */
const FOR = ["First dates.", "Anniversaries.", "Birthdays.", "Nights with friends.", "Graduations.", "Family days.", "Business lunches.", "A day on your own."];

/** "27,507" -> "27,000": a count that moves every week, said so that it stays true. */
const about = (n: number) => (Math.floor(n / 1000) * 1000).toLocaleString("en-GH");
const day = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return { name: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }), date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) };
};

export default async function LandingPage() {
  const home = await loadHome(createServiceClient());
  const store = storeLink("home_page");

  return (
    <Site>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_LD).replace(/</g, "\\u003c") }} />
      <div className="s-wrap">
        {/*
          Supabase falls back to the Site URL when a redirect is not
          allow-listed, so a failed auth link, or a Google sign-in meant for the
          app, lands here. Both explain themselves; neither draws anything
          otherwise.
        */}
        <ReturnToApp />
        <AuthErrorNotice />

        <section className="s-hero">
          <h1 className="s-poster">Your whole night out, planned to the cedi.</h1>
          <p className="s-lede">
            Say who’s coming and what you want to spend. Duro! picks the places, what to order and the ride between them, from real menus in Accra and Kumasi.
          </p>
          <StoreBadge href={store} page="home" qr />
        </section>

        <Evenings bills={home.bills} />
        <p className="s-note" style={{ marginTop: 14 }}>
          {home.bills.length ? "Every price is from the place’s own menu. Rides are estimates. " : ""}Free on iPhone; not on Android yet.
        </p>

        <section className="s-sec">
          <h2 className="s-vh">What Duro! plans</h2>
          <ul className="s-poster s-loud">
            {FOR.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>

        <section className="s-sec">
          <div className="s-sec-top">
            <h2 className="s-h2">Then it comes with you</h2>
          </div>
          <div className="s-screens" tabIndex={0} role="group" aria-label="Three screens from the app">
            <AppScreen name="plan" alt="A finished plan in Duro!, with each stop, its price and the total" title="Change anything" text="Swap a place or push the time back, and the total follows." />
            <AppScreen name="ask" alt="Durobot answering a question about rooftop bars in Accra" title="Ask Durobot" text="It only names places Duro! knows, with what they really charge." />
            <AppScreen name="split" alt="A birthday bill being split between five people" title="Settle up" text="A birthday for six, paid by the other five. Or spin a wheel for who pays." />
          </div>
        </section>

        <section className="s-sec">
          <div className="s-sec-top">
            <h2 className="s-h2">Every price, before you go</h2>
            <p className="s-lede">{home.prices >= 1000 ? `More than ${about(home.prices)} prices from menus in Ghana, free to read.` : "Menus from all over Ghana, free to read."}</p>
          </div>
          <MenuSearch />
          {home.places.length >= 4 ? (
            <ul className="s-photos s-photos-few" style={{ marginTop: 34 }}>
              {home.places.slice(0, home.places.length >= 8 ? 8 : 4).map((p) => (
                <li key={p.id}>
                  <Link href={p.href} prefetch={false}>
                    <Pic src={p.image} alt="" sizes="(min-width: 700px) 280px, 46vw" />
                    <h3 className="s-h3">{p.name}</h3>
                    {p.area ? <span className="s-note">{p.area}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {home.events.length || home.posts.length ? (
          <div className="s-sec s-two">
            {home.events.length ? (
              <section>
                <h2 className="s-h2" style={{ marginBottom: 26 }}>
                  Coming up
                </h2>
                <ul className="s-list">
                  {home.events.map((e) => (
                    <Coming key={e.id} e={e} />
                  ))}
                </ul>
              </section>
            ) : null}
            {home.posts.length ? (
              <section>
                <h2 className="s-h2" style={{ marginBottom: 26 }}>
                  Where to go
                </h2>
                <ul className="s-list s-list-plain">
                  {home.posts.map((p) => (
                    <li key={p.slug}>
                      <Link href={`/blog/${p.slug}`} prefetch={false}>
                        {p.image ? <Pic src={p.image} alt="" sizes="76px" /> : null}
                        <span className="s-list-name">{p.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p style={{ marginTop: 20 }}>
                  <Link href="/blog" prefetch={false} className="s-link">
                    A new one every morning
                  </Link>
                </p>
              </section>
            ) : null}
          </div>
        ) : null}

        <section className="s-sec">
          <Link href={guidePath(FEATURED_GUIDE)} prefetch={false} className="s-banner">
            {/* A Wikimedia picture, credited below: its own server resizes it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={FEATURED_GUIDE.hero.uri} alt="" loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <div>
              <h2 className="s-h2">{FEATURED_GUIDE.title}</h2>
              <p>{FEATURED_GUIDE.teaser}. The border, the market, the beach and what each part costs.</p>
            </div>
          </Link>
          <p className="s-credit" style={{ marginTop: 8 }}>
            {FEATURED_GUIDE.hero.credit}
          </p>
        </section>

        <section className="s-sec" id="venues" style={{ scrollMarginTop: 0 }}>
          <div className="s-sec-top">
            <h2 className="s-h2">Is your place in here?</h2>
            <p className="s-lede">Duro! puts it in front of people deciding where to go. Being listed costs nothing.</p>
          </div>
          <ul className="s-doors">
            <li>
              <h3 className="s-h3">Restaurants, bars and cafés</h3>
              <p>
                Keep your menu, prices, hours and events right yourself. Not listed yet?{" "}
                <a className="s-link" href={`mailto:${CONTACT}?subject=Listing%20on%20Duro!`}>
                  Ask us
                </a>
                .
              </p>
              <Link href="/venue/login" prefetch={false} className="s-link">
                Venue sign in
              </Link>
            </li>
            <li>
              <h3 className="s-h3">Event planners</h3>
              <p>Post your nights and they go into plans for the right date, entry price included.</p>
              <Link href="/planner/login" prefetch={false} className="s-link">
                Event planner sign in
              </Link>
            </li>
            <li>
              <h3 className="s-h3">Cake and flower shops</h3>
              <p>Be there when somebody is planning a birthday or an anniversary.</p>
              <Link href="/vendor/apply" prefetch={false} className="s-link">
                Apply to sell
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </Site>
  );
}

function Coming({ e }: { e: HomeEvent }) {
  const d = day(e.date);
  const at = e.time ? clock(e.time) : null;
  return (
    <li>
      <Link href={`/e/${e.id}`} prefetch={false}>
        <span className="s-poster s-list-day">
          <small>{d.name}</small>
          {d.date}
        </span>
        <span className="s-row">
          <span className="s-list-name">{e.title}</span>
          {e.price != null ? (
            <>
              <span className="s-dots" aria-hidden />
              <Fig price={e.price} />
            </>
          ) : null}
        </span>
        <span className="s-note">{[at ? `${at.at} ${at.half}` : null, e.where].filter(Boolean).join(", ")}</span>
      </Link>
    </li>
  );
}
