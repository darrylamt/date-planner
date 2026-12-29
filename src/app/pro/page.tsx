import type { Metadata } from "next";
import Link from "next/link";
import { figure, PriceRow } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { FREE_MONTHLY_MESSAGES, PRO_MONTHLY_MESSAGES } from "@/lib/entitlements";
import { storeLink } from "@/lib/links";
import { paidUntil, planPrice, renewalOf } from "@/lib/paystack";
import { SITE_URL } from "@/lib/site";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SubscribeButtons } from "./SubscribeButtons";

/*
 * Duro Pro on the website, paid through Paystack (owner, 14 Nov 2026): card,
 * MTN MoMo or Telecel Cash. Not linked from the iPhone app (Apple's rule), nor
 * from the header and footer of the pages the app opens (components/site/Site);
 * shared as duroplans.com/pro. A web subscriber is Pro in the app as soon as
 * they sign in with the same account.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Duro! Pro",
  description: "Plan dates and nights out with Durobot, unlimited trips and stars. Pay with card, MTN MoMo or Telecel Cash.",
  alternates: { canonical: `${SITE_URL}/pro` },
};

/**
 * What each account gets, as a menu sets two sizes of a dish. Every line is
 * something the app or the server checks for: lib/entitlements (messages),
 * api/trip/generate (trips), 0103 (stars), 0113 (lists and alerts), 0112
 * (Surprise mode).
 */
const GETS: { what: string; more?: string; free: string; pro: string }[] = [
  { what: "Evenings planned to your budget", free: "Yes", pro: "Yes" },
  { what: "Messages to Durobot, a month", more: "Plan by chatting, or ask what’s good when you arrive.", free: String(FREE_MONTHLY_MESSAGES), pro: String(PRO_MONTHLY_MESSAGES) },
  { what: "Trips across Ghana, a month", more: "The way there, where to stay and every day planned.", free: "1", pro: "No limit" },
  { what: "Places you star", free: "10", pro: "No limit" },
  { what: "Lists to sort your stars into", free: "No", pro: "Yes" },
  { what: "A note when a starred place changes a price or adds an event", free: "No", pro: "Yes" },
  { what: "Surprise mode", more: "They see each stop of your plan only when it’s time to go.", free: "No", pro: "Yes" },
];

const longDate = (at: string | Date) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type Held = { source: string | null; status: string; expires: string | null; subscription: string | null };

/** How this account has Pro and what happens next, and what the button to Paystack's own page is for. */
async function standing(pro: Held): Promise<{ say: string; button?: string }> {
  if (pro.source === "apple") return { say: "It’s through the App Store. Manage it on your iPhone: Settings, your name, then Subscriptions." };
  if (pro.source === "play") return { say: "It’s through Google Play. Manage it in the Play Store: your profile, then Payments & subscriptions." };
  if (!pro.expires) return { say: "Thanks for being part of Duro!" };
  if (pro.source === "trial" || pro.source === "share") return { say: `Your free week runs until ${longDate(pro.expires)}.` };
  if (pro.source !== "paystack") return { say: `Yours until ${longDate(pro.expires)}.` };
  if (pro.status === "in_grace") return { say: `Your last payment didn’t go through. Change your card or number by ${longDate(pro.expires)} to stay on Pro.`, button: "Change card or number" };
  const renewal = pro.subscription ? await renewalOf(pro.subscription) : null;
  if (renewal?.next) return { say: `Your next payment is on ${longDate(renewal.next)}. Cancel before then and nothing more is taken.`, button: "Change or cancel" };
  if (renewal) return { say: `You’ve cancelled. Pro stays on until ${longDate(paidUntil(pro.expires))}.` };
  return { say: `Paid until ${longDate(paidUntil(pro.expires))}. It renews unless you cancel.`, button: "Change or cancel" };
}

export default async function ProPage({ searchParams }: { searchParams: { manage?: string } }) {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  const signedIn = Boolean(user && !user.is_anonymous);
  const [monthly, yearly] = await Promise.all([planPrice("monthly"), planPrice("yearly")]);

  let pro: Held | null = null;
  if (signedIn) {
    const { data, error } = await createServiceClient().from("entitlements").select("tier, status, source, expires_at, paystack_subscription").eq("user_id", user!.id).maybeSingle();
    // Not "not on Pro": that would offer somebody who pays already the chance to pay twice.
    if (error) throw error;
    const r = data as { tier: string; status: string; source: string | null; expires_at: string | null; paystack_subscription: string | null } | null;
    if (r?.tier === "pro" && (r.status === "active" || r.status === "in_grace") && (!r.expires_at || new Date(r.expires_at) > new Date())) {
      pro = { source: r.source, status: r.status, expires: r.expires_at, subscription: r.paystack_subscription };
    }
  }
  // Somebody on a free week can go on to pay; anybody else on Pro already has it.
  const buys = !pro || pro.source === "trial" || pro.source === "share";
  const now = pro ? await standing(pro) : null;

  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap">
        <section className="s-sky s-sky-night s-invite s-pro">
          <div className="s-invite-say">
            <h1 className="s-h1">{pro ? "You’re on Pro" : "Never spend 30 minutes figuring out where to go again"}</h1>
            <p className="s-lede">{pro ? "On this account, here and in the app." : "Duro! Pro plans with you, whenever you ask."}</p>
          </div>
          <div className="s-rsvp">
            <h2 className="s-poster s-rsvp-h">{!pro ? "Get Duro! Pro" : buys ? "Keep Pro" : "Your subscription"}</h2>
            {now ? <p>{now.say}</p> : null}
            {now?.button && pro?.subscription ? (
              <a href="/api/paystack/manage" className="s-btn s-btn-line">
                {now.button}
              </a>
            ) : null}
            {buys ? (
              <>
                {signedIn ? (
                  <SubscribeButtons monthly={monthly} yearly={yearly} />
                ) : (
                  <>
                    {monthly || yearly ? (
                      <div className="s-pro-prices">
                        {yearly ? <PriceRow fig={<span className="s-fig">GHS {figure(yearly)}</span>}>A year</PriceRow> : null}
                        {monthly ? <PriceRow fig={<span className="s-fig">GHS {figure(monthly)}</span>}>A month</PriceRow> : null}
                      </div>
                    ) : null}
                    <Link href="/login?next=/pro" prefetch={false} className="s-btn s-btn-hot s-btn-wide">
                      Sign in to subscribe
                    </Link>
                    <p className="s-note">Use the same account as in the app, so Pro turns on there too.</p>
                  </>
                )}
                <p className="s-note">Pay with card, MTN MoMo or Telecel Cash. Cancel any time.</p>
              </>
            ) : null}
            {searchParams.manage === "failed" ? (
              <p role="alert" className="s-say s-say-bad">
                We couldn’t open the subscription page. Try again, or write to{" "}
                <a href="mailto:support@duroplans.com" className="s-link">
                  support@duroplans.com
                </a>
                .
              </p>
            ) : null}
          </div>
        </section>

        <section className="s-sec">
          <table className="s-gets">
            <caption className="s-h2">{pro ? "What you have" : "What you get"}</caption>
            <thead>
              <tr>
                <td />
                <th scope="col">Free</th>
                <th scope="col">Pro</th>
              </tr>
            </thead>
            <tbody>
              {GETS.map((g) => (
                <tr key={g.what}>
                  <th scope="row">
                    {g.what}
                    {g.more ? <small>{g.more}</small> : null}
                  </th>
                  <td>{g.free}</td>
                  <td>{g.pro}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="s-note s-pro-small">
            Payments are handled by Paystack. Pro renews each month or year at the price shown until you cancel; cancelling keeps Pro until the end of what you paid for. See our{" "}
            <Link href="/terms" prefetch={false} className="s-link">
              terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" prefetch={false} className="s-link">
              privacy policy
            </Link>
            .
          </p>
        </section>

        <section className="s-sec s-end">
          <h2 className="s-h2">Pro lives in the app</h2>
          <StoreBadge href={storeLink("pro_page")} qr />
        </section>
      </div>
    </Site>
  );
}
