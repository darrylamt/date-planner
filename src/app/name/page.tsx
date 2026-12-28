import type { Metadata } from "next";
import { AppScreen } from "@/components/site/AppScreen";
import { PriceRow } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { storeLink } from "@/lib/links";
import { SITE_URL } from "@/lib/site";

const title = "Aduro is now Duro!";
const description = "The vote is in. Same app, same plans, new name.";
export const metadata: Metadata = { title, description, alternates: { canonical: `${SITE_URL}/name` } };

/*
 * The final count. Voting closed at noon on 1 October 2026 (lib/namePoll.ts,
 * where the server refuses a vote after it), so these no longer change; the
 * whole of it, with who suggested what, is in the admin.
 */
const COUNT: [string, number][] = [
  ["Duro!", 31],
  ["Outy", 14],
  ["Outly", 8],
  ["Hang!", 8],
  ["Something else", 12],
];

/** Where the link people voted on goes now: what won, and the app. */
export default function NamePage() {
  const total = COUNT.reduce((n, [, votes]) => n + votes, 0);
  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap s-beside">
        <div>
          <h1 className="s-h1">Aduro is now Duro!</h1>
          <p className="s-lede" style={{ marginTop: 18 }}>
            You voted, and the short one won. Same app, same plans.
          </p>
          <ul className="s-asked">
            {COUNT.map(([name, votes]) => (
              <PriceRow key={name} as="li" fig={<span className="s-fig">{votes}</span>}>
                {name}
              </PriceRow>
            ))}
          </ul>
          <p className="s-note" style={{ marginBottom: 26 }}>
            {total} votes, counted on 1 October 2026.
          </p>
          <StoreBadge href={storeLink("name_poll")} page="name_poll" qr />
        </div>
        <AppScreen name="plan" alt="A finished plan in Duro!: an evening in Osu, three places, GHS 795 of a budget of GHS 800" />
      </div>
    </Site>
  );
}
