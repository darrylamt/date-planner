import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PriceRow } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { PRO_MONTHLY_MESSAGES } from "@/lib/entitlements";
import { storeLink } from "@/lib/links";
import { grantPaystackPro, paystack, periodFrom, planIdOf, type PlanId } from "@/lib/paystack";
import { createServiceClient } from "@/lib/supabase/server";
import { Celebrate } from "./Celebrate";

/*
 * Where Paystack sends the browser after paying (Test/Live Callback URL:
 * https://www.duroplans.com/pro/done). The payment is checked with Paystack
 * here and Pro turned on at once, so nobody waits for the webhook; the
 * webhook does the same again and keeps renewals going. "Welcome" is only
 * said once it is saved.
 *
 * Made a moment (owner, 15 Nov 2026: "the success page should be more
 * exciting"): paper in the brand colours, their name as large as the page
 * allows, and what they now have set out like the bill it is, line by line.
 */
export const dynamic = "force-dynamic";
// Read as it is now, never as it was at this person's last payment (Next keeps the reads of a page like this one).
export const fetchCache = "force-no-store";
export const metadata: Metadata = { title: "Welcome to Duro! Pro", robots: { index: false } };

type Tx = {
  status: string;
  paid_at?: string | null;
  metadata?: { user_id?: string; plan?: string } | null;
  plan?: { plan_code?: string } | string | null;
  customer?: { customer_code?: string; email?: string };
};

/** What Pro opened, as lines of a bill (the same list as /pro, without what was free already). */
const YOURS: [string, string][] = [
  ["Ask Durobot", `${PRO_MONTHLY_MESSAGES} a month`],
  ["Trips across Ghana", "No limit"],
  ["Places you star", "No limit"],
  ["Lists for your stars", "Yes"],
  ["Notes from starred places", "Yes"],
  ["Surprise mode", "Yes"],
];

export default async function ProDone({ searchParams }: { searchParams: { reference?: string; trxref?: string } }) {
  const ref = (searchParams.reference || searchParams.trxref || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
  // Paystack always says which payment. Opened without one, there is nothing here to tell; /pro knows how they stand.
  if (!ref) redirect("/pro");
  const res = await paystack<Tx>("GET", `/transaction/verify/${encodeURIComponent(ref)}`).catch(() => null);
  const tx = res?.status ? res.data : null;
  // Paystack didn't say, unless it is that there is no such payment: nobody may be told that nothing was charged.
  const unknown = !tx && !/not found/i.test(res?.message ?? "");
  const paid = tx?.status === "success";
  const planCode = typeof tx?.plan === "string" ? tx.plan : tx?.plan?.plan_code;
  const plan: PlanId | null = planIdOf(planCode) ?? (tx?.metadata?.plan === "yearly" || tx?.metadata?.plan === "monthly" ? tx.metadata.plan : null);
  const userId = tx?.metadata?.user_id;
  let ok = false;
  if (tx && paid && plan && userId) {
    ok = await grantPaystackPro(userId, { plan, customer: tx.customer?.customer_code ?? null, until: periodFrom(tx.paid_at, plan) }).then(
      () => true,
      (e) => {
        console.error("a website payment is not saved yet; the webhook goes on trying", ref, e);
        return false;
      }
    );
  }

  if (!ok) {
    // The same address again asks Paystack, and tries to save, again.
    const again = `/pro/done?reference=${encodeURIComponent(ref)}`;
    const wait = unknown
      ? "We couldn’t ask about your payment just now. If it went through, Pro turns on by itself in a few minutes."
      : tx?.status === "pending" || tx?.status === "ongoing"
        ? "Your payment is still being confirmed. If you paid with mobile money, approve it on your phone. Pro turns on by itself once it goes through."
        : paid && plan && userId
          ? "Your payment went through, but we couldn’t turn Pro on just yet. It turns on by itself in a few minutes."
          : null;
    return wait ? (
      <Said title="Almost there">
        <p className="s-lede">{wait}</p>
        <a href={again} className="s-btn">
          Check again
        </a>
      </Said>
    ) : paid ? (
      <Said title="Your payment went through">
        <p className="s-lede">
          We can’t tell which account it’s for. Write to{" "}
          <a href="mailto:support@duroplans.com" className="s-link">
            support@duroplans.com
          </a>{" "}
          and we’ll sort it out.
        </p>
      </Said>
    ) : (
      <Said title="That didn’t go through">
        <p className="s-lede">
          Nothing was charged. You can try again, or write to{" "}
          <a href="mailto:support@duroplans.com" className="s-link">
            support@duroplans.com
          </a>
          .
        </p>
        <Link href="/pro" prefetch={false} className="s-btn">
          Try again
        </Link>
      </Said>
    );
  }

  const { data: u } = await createServiceClient().auth.admin.getUserById(userId!);
  const meta = u?.user?.user_metadata as { full_name?: string; name?: string; display_name?: string } | undefined;
  const firstName = (meta?.display_name || meta?.full_name || meta?.name || "").trim().split(/\s+/)[0] || null;
  // What this payment covers, to the day. Our own row runs a few days longer (GRACE_DAYS), which is not theirs to count on.
  const until = periodFrom(tx!.paid_at, plan!)?.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) ?? null;

  return (
    <Site frame="quiet" action={null}>
      <Celebrate />
      <div className="s-wrap">
        <section className="s-sky s-sky-evening s-invite s-pro s-pro-done">
          <div className="s-invite-say">
            <div>
              <h1 className="s-h1">Welcome to Pro{firstName ? `, ${firstName}` : ""}</h1>
              <p className="s-poster s-invite-when">
                {plan === "yearly" ? "A year" : "A month"}
                {until ? `, paid until ${until}` : ""}
              </p>
            </div>
            <div className="s-pro-next">
              <a href="aduro://" className="s-btn s-btn-pale s-only-app">
                Open Duro! and try it
              </a>
              <p>Sign in to the app with this same account and Pro is there. Your receipt is on its way by email from Paystack.</p>
              <p className="s-pro-ways">
                <a href={storeLink("pro_page")} target="_blank" rel="noopener">
                  No app yet? Get it
                </a>
                <Link href="/pro" prefetch={false}>
                  Your subscription
                </Link>
              </p>
            </div>
          </div>
          <div className="s-rsvp">
            <h2 className="s-poster s-rsvp-h">Yours from now</h2>
            <ul className="s-pro-yours">
              {YOURS.map(([what, much]) => (
                <PriceRow key={what} as="li" fig={<span className="s-fig">{much}</span>}>
                  {what}
                </PriceRow>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </Site>
  );
}

/** Not paid, not yet, or not known. */
function Said({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap s-lost">
        <h1 className="s-h1">{title}</h1>
        {children}
      </div>
    </Site>
  );
}
