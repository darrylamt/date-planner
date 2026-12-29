import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/components/site/Site";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Delete your Duro! account",
  description: "How to delete your Duro! account and what happens to your data.",
  alternates: { canonical: `${SITE_URL}/delete-account` },
};

const CONTACT = "support@duroplans.com";

/**
 * The page Google Play links to as the app's account-deletion page: the app's
 * name, the steps first, then what is deleted and what is kept. Matches what
 * /api/account/delete actually does (the auth user goes, and with it every row
 * keyed to it; the few rows that outlive it lose the account, see 0001-0123).
 */
export default function DeleteAccountPage() {
  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap">
        <header className="s-top">
          <h1 className="s-h1">Delete your Duro! account</h1>
        </header>

        <div className="s-goodbye">
          <section>
            <h2 className="s-h2">In the app (fastest)</h2>
            <ol className="s-steps">
              <li>Open Duro! and sign in.</li>
              <li>
                <span>
                  Go to <strong>You</strong> (your profile).
                </span>
              </li>
              <li>
                <span>
                  Tap <strong>Delete account</strong> and confirm.
                </span>
              </li>
            </ol>
            <p className="s-soft">It happens immediately.</p>
          </section>
          <section>
            <h2 className="s-h2">Without the app</h2>
            <p>
              Email{" "}
              <a className="s-link" href={`mailto:${CONTACT}?subject=${encodeURIComponent("Delete my Duro! account")}`}>
                {CONTACT}
              </a>{" "}
              from the address you signed up with, with the subject “Delete my Duro! account”. We delete it within 7 days and reply to confirm.
            </p>
          </section>

          <section className="s-goodbye-all">
            <h2 className="s-h2">Cancel what you pay for first</h2>
            <p>
              Deleting your account does not cancel Duro Pro or a group plan, because Apple or Google holds it. On Android: Play Store app → your profile → <strong>Payments &amp; subscriptions</strong> → Subscriptions. On iPhone: Settings → your name → Subscriptions. If you subscribed on our website, deleting your account cancels that for you.
            </p>
          </section>

          <section>
            <h2 className="s-h2">What is deleted</h2>
            <ul className="s-ruled">
              <li>Your account: email address, name, profile photo and birthday.</li>
              <li>Your saved plans.</li>
              <li>Your conversations with Durobot and your message usage.</li>
              <li>Your reviews, and everything you wrote, sent or voted on in groups.</li>
              <li>Anything else saved to your account in Duro!</li>
            </ul>
          </section>
          <section>
            <h2 className="s-h2">What is kept, without your name</h2>
            <ul className="s-ruled">
              <li>Reports you sent about a venue or about the app: a closed venue is still closed.</li>
              <li>Table requests you sent to a venue, which the venue keeps as its own booking record.</li>
              <li>
                Anonymous activity (places kept or swapped in plans), linked only to a random id made by your phone. To remove that too, use <strong>You → Reset what Duro has learned</strong> before deleting your account.
              </li>
            </ul>
            <p className="s-soft">
              None of these can be traced back to you once the account is gone. The full details are in our{" "}
              <Link className="s-link" href="/privacy" prefetch={false}>
                privacy policy
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </Site>
  );
}
