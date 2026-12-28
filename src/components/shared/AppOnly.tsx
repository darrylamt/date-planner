import type { ReactNode } from "react";
import { Pic } from "@/components/site/Pic";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { storeLink, type StoreCampaign } from "@/lib/links";
import { SITE_URL } from "@/lib/site";

/**
 * Something somebody shared from the app: a place, an event, a film, a trip
 * (owner, 3 Nov 2026: "users can only view if they have the app"). Its name, a
 * picture, when and where, and nothing more: the menu, prices, hours and the
 * way there are in the app.
 *
 * The App Store comes first. A web page can't tell whether a phone has Duro!,
 * and without it Safari answers "Open it in Duro!" with an error; a phone that
 * has it is offered it by Safari's own banner too (lib/links appBanner). On a
 * computer, which has neither, the code carries this page to the phone.
 */
export function AppOnly({
  name,
  facts = [],
  image,
  poster = false,
  credit,
  appPath,
  path,
  say,
  campaign = "shared_place",
}: {
  name: string;
  /** When and where, a line each. */
  facts?: (string | null | undefined)[];
  image: string | null;
  /** The picture is a poster: shown whole and upright, not cropped to a landscape. */
  poster?: boolean;
  credit?: string | null;
  /** The app's own path, opened as aduro://<path>. */
  appPath: string;
  /** This page's address on the site. */
  path: string;
  /** What the app has that this page does not. */
  say: string;
  campaign?: StoreCampaign;
}) {
  return (
    <Site frame="quiet" action={null}>
      <div className={`s-wrap s-spot s-only ${image ? "s-spot-pic" : ""} ${image && poster ? "s-only-poster" : ""}`}>
        <div className="s-spot-say">
          <h1 className="s-h1">{name}</h1>
          <div>
            {facts.filter(Boolean).map((f) => (
              <p key={f} className="s-lede">
                {f}
              </p>
            ))}
          </div>
          <p className="s-only-say">{say}</p>
          <GetOrOpen appPath={appPath} path={path} campaign={campaign} />
        </div>
        {image ? (
          <figure>
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt={`Poster for ${name}`} />
            ) : (
              <Pic src={image} alt={name} sizes="(min-width: 900px) 46vw, 92vw" priority />
            )}
            {credit ? <figcaption className="s-note s-credit">{credit}</figcaption> : null}
          </figure>
        ) : null}
      </div>
    </Site>
  );
}

/** The App Store, and the app itself for a phone that has it. */
export function GetOrOpen({ appPath, path, campaign, open = "Open it in Duro!", note = "Free, and on iPhone only for now." }: { appPath: string; path: string; campaign: StoreCampaign; open?: string; note?: ReactNode }) {
  return (
    <div className="s-only-acts">
      <StoreBadge href={storeLink(campaign)} qr={`${SITE_URL}${path}`} />
      <a href={`aduro://${appPath}`} className="s-btn s-btn-line s-only-app">
        {open}
      </a>
      {note ? <p className="s-note">{note}</p> : null}
    </div>
  );
}
