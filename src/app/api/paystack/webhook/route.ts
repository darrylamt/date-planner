import { NextResponse } from "next/server";
import { alertOwner } from "@/lib/outage";
import { createServiceClient } from "@/lib/supabase/server";
import { grantPaystackPro, periodFrom, planOf, signedByPaystack, userForCustomer, type Plan } from "@/lib/paystack";

/*
 * Paystack tells us about payments and subscriptions here (Settings → API
 * Keys & Webhooks → Webhook URL: https://www.duroplans.com/api/paystack/webhook).
 * Only signed bodies are read. 200 means that an event has been dealt with,
 * or is one we ignore on purpose. Whatever could not be read or saved answers
 * 500, and Paystack sends it again (since 29 Dec 2026). Until then somebody
 * could have paid while the database was away and been left without Pro.
 *
 * - charge.success on a Pro plan: Pro on, or extended a period.
 * - subscription.create: the subscription's code and next renewal kept.
 * - invoice.payment_failed: Pro kept, marked in grace, until the date runs out.
 * - subscription.not_renew: cancelled, Pro kept to the end of what was paid.
 * - subscription.disable: the subscription has ended, Pro off (unless held some other way).
 */
export const dynamic = "force-dynamic";

type Ev = {
  event: string;
  data: {
    reference?: string;
    status?: string;
    paid_at?: string | null;
    metadata?: { user_id?: string } | string | null;
    customer?: { customer_code?: string; email?: string };
    plan?: Plan | string;
    subscription_code?: string;
    next_payment_date?: string | null;
    subscription?: { subscription_code?: string; next_payment_date?: string | null; plan?: { plan_code?: string } };
  };
};

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const meta = (m: Ev["data"]["metadata"]) => (m && typeof m === "object" ? m.user_id : undefined);

export async function POST(req: Request) {
  const raw = await req.text();
  if (!signedByPaystack(raw, req.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }
  let ev: Ev;
  try {
    ev = JSON.parse(raw) as Ev;
  } catch {
    return NextResponse.json({ ignored: "not json" });
  }
  const d = ev.data ?? {};
  const customer = d.customer?.customer_code ?? null;
  const db = createServiceClient();

  try {
    if (ev.event === "charge.success") {
      const plan = planOf(d.plan);
      if (!plan) return NextResponse.json({ ignored: "not a Pro plan" });
      const userId = await userForCustomer(customer, meta(d.metadata));
      if (!userId) {
        // Sent again, it would say no more than it does now: somebody has to look.
        await alertOwner({
          key: `pro-payment:${customer}`,
          area: "payment",
          title: "A Pro payment with no account",
          body: `Someone paid for Pro on the website and we can't tell which account it's for. In Paystack, open Transactions and find ${d.reference ?? customer}.`,
        });
        return NextResponse.json({ ignored: "no account for this payment" });
      }
      await grantPaystackPro(userId, { plan, customer, until: periodFrom(d.paid_at, plan) });
      return NextResponse.json({ ok: true });
    }

    if (ev.event === "subscription.create") {
      const plan = planOf(d.plan);
      if (!plan) return NextResponse.json({ ignored: "not a Pro plan" });
      const userId = await userForCustomer(customer, null, d.subscription_code);
      // Here before its first payment, which is what says whose it is. Not a 200, so it comes again; let go, they could never cancel from /pro.
      if (!userId) return NextResponse.json({ error: "no account for this subscription yet" }, { status: 404 });
      await grantPaystackPro(userId, {
        plan,
        customer,
        subscription: d.subscription_code ?? null,
        until: d.next_payment_date ? new Date(d.next_payment_date) : null,
      });
      return NextResponse.json({ ok: true });
    }

    if (ev.event === "invoice.payment_failed") {
      const userId = await userForCustomer(customer, null, d.subscription?.subscription_code);
      if (userId) {
        // This can arrive late: somebody whose Pro has weeks to run has paid since, and is left alone.
        const { error } = await db.from("entitlements").update({ status: "in_grace" }).eq("user_id", userId).eq("source", "paystack").lte("expires_at", inDays(10));
        if (error) throw error;
      }
      return NextResponse.json({ ok: true });
    }

    if (ev.event === "subscription.not_renew") {
      // Cancelled: nothing changes until the paid period runs out (expires_at).
      return NextResponse.json({ ok: true });
    }

    if (ev.event === "subscription.disable") {
      const userId = await userForCustomer(customer, null, d.subscription_code);
      if (userId) {
        const { error } = await db
          .from("entitlements")
          .update({ tier: "free", status: "cancelled" })
          .eq("user_id", userId)
          .eq("source", "paystack")
          .lte("expires_at", inDays(1));
        if (error) throw error;
      }
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    // Not a 200: Paystack sends it again.
    console.error("paystack webhook failed", ev.event, e);
    // With the database away this gets no further than the payment did, and the next try sees to both. If it is up and
    // refuses the save, no number of tries will do, and this is what gets through.
    if (ev.event === "charge.success") {
      await alertOwner({
        key: "pro-payment-unsaved",
        area: "payment",
        title: "A Pro payment isn't saved yet",
        body: `Someone paid for Pro on the website and saving it failed. It tries again by itself. If you get this twice, find ${d.reference ?? customer} in Paystack, under Transactions.`,
      });
    }
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ ignored: ev.event });
}
