import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/components/site/Site";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Duro! support",
  description: "Get help with Duro!: plans, Durobot, Duro Pro, your account and listing your place.",
  alternates: { canonical: `${SITE_URL}/support` },
};

const SUPPORT = "support@duroplans.com";
const PARTNERS = "partners@duroplans.com";

/** The App Store's Support URL: who to write to, and answers to the questions people ask most. */
export default function SupportPage() {
  return (
    <Site>
      <div className="s-wrap">
        <header className="s-top">
          <h1 className="s-h1">How can we help?</h1>
          <p className="s-lede">
            Write to us and a person replies, usually within a day. In the app you can also go to <strong>You → Report a problem</strong>, which sends us the screen and the app version with your message.
          </p>
          <p>
            <a className="s-poster s-mail" href={`mailto:${SUPPORT}`}>
              {SUPPORT}
            </a>
          </p>
        </header>
        <ul className="s-parts">
          <li>
            <h2 className="s-h3">A price is wrong, or a place has closed</h2>
            <p className="s-soft">Open the place in the app and tap Report. We check every report and fix the catalogue.</p>
          </li>
          <li>
            <h2 className="s-h3">A message or a person in a group</h2>
            <p className="s-soft">
              Press and hold the message and tap Report: a person on our team looks at it within a day. To stop seeing somebody, open the group’s details, tap their name and choose Block. They aren’t told. If it can’t wait, write to us.
            </p>
          </li>
          <li>
            <h2 className="s-h3">Subscriptions and billing</h2>
            <p className="s-soft">
              Duro Pro is billed by Apple, and so is a group plan. To cancel, open your iPhone’s Settings → your name → Subscriptions, and tap Duro! there. On a new phone, open the plan in the app and tap Restore Purchases.
            </p>
          </li>
          <li>
            <h2 className="s-h3">Deleting your account</h2>
            <p className="s-soft">
              In the app: You → Delete account. Or see{" "}
              <Link className="s-link" href="/delete-account" prefetch={false}>
                how to delete your account
              </Link>
              .
            </p>
          </li>
          <li>
            <h2 className="s-h3">Listing your venue, stay or event</h2>
            <p className="s-soft">
              Write to{" "}
              <a className="s-link" href={`mailto:${PARTNERS}`}>
                {PARTNERS}
              </a>
              .
            </p>
          </li>
          <li>
            <h2 className="s-h3">Privacy and terms</h2>
            <p className="s-ways">
              <Link className="s-link" href="/privacy" prefetch={false}>
                Privacy policy
              </Link>
              <Link className="s-link" href="/terms" prefetch={false}>
                Terms of use
              </Link>
            </p>
          </li>
        </ul>
      </div>
    </Site>
  );
}
