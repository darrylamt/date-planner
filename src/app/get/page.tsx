import type { Metadata } from "next";
import { AppScreen } from "@/components/site/AppScreen";
import { PriceRow } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { storeLink } from "@/lib/links";
import { SITE_URL } from "@/lib/site";

/**
 * Where "plan a date" goes now.
 *
 * Planning happens in the app and nowhere else. The web kept a full copy of
 * the questionnaire, which meant two implementations of every question, two
 * budget sliders and two places for a change to be forgotten, and the one on
 * the web was the one nobody used.
 *
 * So this page has one job: hand over the app. What it shows is what the app
 * asks, in the app's own words and order (planConstants stepsFor), with the
 * answers that made the plan on the phone beside it.
 */
export const metadata: Metadata = {
  title: "Get Duro! for iPhone",
  description: "Answer six questions and Duro! plans the whole evening in Accra or Kumasi: the places, what to order and the rides, inside your budget. Free on iPhone.",
  alternates: { canonical: `${SITE_URL}/get` },
};

const ASKED: [string, string][] = [
  ["What’s the occasion?", "Date night"],
  ["How many of you?", "Two"],
  ["Where in Accra?", "Osu"],
  ["What’s the budget?", "GHS 800"],
  ["Which day?", "Saturday"],
  ["What time?", "6:30 PM"],
];

export default function GetTheAppPage({ searchParams }: { searchParams: { from?: string; p?: string } }) {
  // Sent by "Plan your own" on a shared plan: the download belongs to sharing.
  const campaign = searchParams.from === "plan" ? "shared_plan" : "get_page";
  const slug = searchParams.p && /^[a-z2-9]{10}$/.test(searchParams.p) ? searchParams.p : undefined;
  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap s-beside">
        <div>
          <h1 className="s-h1">Six questions and the evening is planned</h1>
          <p className="s-lede" style={{ margin: "18px 0 26px" }}>
            Duro! is free on iPhone.
          </p>
          <StoreBadge href={storeLink(campaign)} page="get" slug={slug} qr />
          <ul className="s-asked">
            {ASKED.map(([q, a]) => (
              <PriceRow key={q} as="li" fig={<span className="s-fig">{a}</span>}>
                {q}
              </PriceRow>
            ))}
          </ul>
          <p className="s-note">
            On Android? Not yet. A plan somebody shares with you still opens in any browser.
          </p>
        </div>
        <AppScreen name="plan" alt="The finished plan: an evening in Osu, three places, GHS 795 of a budget of GHS 800" />
      </div>
    </Site>
  );
}
