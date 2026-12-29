import { createHmac, timingSafeEqual } from "node:crypto";
import { isPro } from "./entitlements";
import { createServiceClient } from "./supabase/server";

/*
 * Duro Pro on the website, through Paystack (owner, 14 Nov 2026): card,
 * MTN MoMo or Telecel Cash. Server only: the secret key never leaves it.
 *
 * Apple does not allow the iPhone app to link here or mention it, so nothing
 * in the app points to these pages. Someone who subscribes here is Pro in
 * the app when signed in, because both read the same entitlements row.
 */

export type PlanId = "monthly" | "yearly";

/** Plan codes from the Paystack dashboard (Recurring → Plans). Test mode until launch. */
export const PLANS: Record<PlanId, { code: string; label: string; months: number }> = {
  monthly: { code: process.env.PAYSTACK_PLAN_MONTHLY || "PLN_jflnetmmeyj1oxi", label: "Monthly", months: 1 },
  yearly: { code: process.env.PAYSTACK_PLAN_YEARLY || "PLN_qg21qwb97c490ea", label: "Yearly", months: 12 },
};

export const planIdOf = (code: string | null | undefined): PlanId | null =>
  (Object.keys(PLANS) as PlanId[]).find((k) => PLANS[k].code === code) ?? null;

/** Days of Pro kept past a renewal date, so a late MoMo approval does not cut anyone off. */
const GRACE_DAYS = 3;

/** What Paystack said, and `missing` when it holds no such thing (a code from test mode, asked about with the live key). */
type Answer<T> = { status: boolean; message: string; data: T; missing?: boolean };

export async function paystack<T = unknown>(method: "GET" | "POST", path: string, body?: unknown): Promise<Answer<T>> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  const res = await fetch(`https://api.paystack.co${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  return { ...((await res.json()) as Answer<T>), missing: res.status === 404 };
}

/** A webhook really came from Paystack: HMAC SHA-512 of the raw body with the secret key. */
export function signedByPaystack(raw: string, signature: string | null): boolean {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(raw).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The plan's price as Paystack holds it, in cedis. Cached an hour. */
export async function planPrice(id: PlanId): Promise<number | null> {
  try {
    const key = process.env.PAYSTACK_SECRET_KEY;
    if (!key) return null;
    const res = await fetch(`https://api.paystack.co/plan/${PLANS[id].code}`, {
      headers: { Authorization: `Bearer ${key}` },
      next: { revalidate: 3600 },
    });
    const j = (await res.json()) as { status: boolean; data?: { amount: number } };
    return j.status && j.data ? j.data.amount / 100 : null;
  } catch {
    return null;
  }
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
/** One plan period on from when a payment was made, not from now: re-reading a payment must never extend Pro. */
export const periodFrom = (paidAt: string | null | undefined, plan: PlanId): Date | null => (paidAt ? addMonths(new Date(paidAt), PLANS[plan].months) : null);
function addMonths(d: Date, n: number): Date {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x;
}

/**
 * Turn Pro on, or extend it, for a Paystack payment.
 *
 * Never shortens what the account already holds: Pro given for good stays so,
 * and an App Store subscription that runs longer keeps its date.
 *
 * Throws when the database can't be read or won't save (owner, 29 Dec 2026).
 * It used to say nothing, so Paystack was told that all was well and never
 * sent the payment again: somebody could have paid and been left without Pro.
 */
export async function grantPaystackPro(
  userId: string,
  opts: { plan: PlanId; until?: Date | null; customer?: string | null; subscription?: string | null }
): Promise<void> {
  const db = createServiceClient();
  const { data: row, error: unread } = await db.from("entitlements").select("tier, status, expires_at").eq("user_id", userId).maybeSingle();
  // Not the same as holding nothing: a longer Pro would be written over.
  if (unread) throw unread;
  const held = row as { tier: string; status: string; expires_at: string | null } | null;
  const until = addDays(opts.until ?? addMonths(new Date(), PLANS[opts.plan].months), GRACE_DAYS);
  const codes = {
    ...(opts.customer ? { paystack_customer: opts.customer } : {}),
    ...(opts.subscription ? { paystack_subscription: opts.subscription } : {}),
    paystack_plan: PLANS[opts.plan].code,
  };
  // What they have runs longer than this: it stays, and only the Paystack codes are kept, for renewals and "Manage".
  const longer = held !== null && isPro(held) && (!held.expires_at || new Date(held.expires_at) > until);
  const { error: unsaved } = longer
    ? await db.from("entitlements").update(codes).eq("user_id", userId)
    : await db.from("entitlements").upsert(
        { user_id: userId, tier: "pro", status: "active", source: "paystack", expires_at: until.toISOString(), ...codes, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
  if (unsaved) throw unsaved;
}

export type Plan = { plan_code?: string; name?: string; interval?: string } | null;
type Held = { subscription_code?: string; email_token?: string; status?: string; plan?: Plan };
/** One of our plans: today's by code, and by name ("Duro Pro Monthly") the ones before a price change, whose subscribers stay on them. */
const isOurs = (plan: Held["plan"]) => planIdOf(plan?.plan_code) !== null || /\bduro\b/i.test(plan?.name ?? "");
/**
 * Which of our plans a payment is for. One from before a price change goes by
 * its name ("Duro Pro Monthly") and how often it is charged: whoever is on it
 * still pays, and is owed Pro as much as anybody.
 */
export function planOf(plan: Plan | string | undefined): PlanId | null {
  const known = planIdOf(typeof plan === "string" ? plan : plan?.plan_code);
  if (known || !plan || typeof plan === "string" || !/\bduro\b\W*pro\b/i.test(plan.name ?? "")) return known;
  return /annual|year/i.test(`${plan.interval ?? ""} ${plan.name ?? ""}`) ? "yearly" : "monthly";
}
/** Paystack's words for a subscription that will not be charged again. */
const OVER = new Set(["cancelled", "completed", "non-renewing"]);

/**
 * Stop what this account pays for on the website, before the account goes
 * (owner, 27 Dec 2026). Deleting it left the subscription running, with
 * nobody able to sign in and end it.
 *
 * Every subscription the customer has to a Pro plan, not only the one written
 * down last: somebody who went from monthly to yearly can hold both. True once
 * nothing is left to charge. False when Paystack could not be reached or would
 * not stop one; the account has to stay then, because it is the only way back
 * to cancelling. Throws when our own row could not be read.
 */
export async function endPaystackSubscriptions(userId: string): Promise<boolean> {
  const { data, error } = await createServiceClient().from("entitlements").select("paystack_customer, paystack_subscription").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  const row = data as { paystack_customer: string | null; paystack_subscription: string | null } | null;
  if (!row?.paystack_customer && !row?.paystack_subscription) return true;

  try {
    const found = new Map<string, Held>();
    if (row.paystack_customer) {
      const who = await paystack<{ id: number }>("GET", `/customer/${encodeURIComponent(row.paystack_customer)}`);
      if (!who.status && !who.missing) return false;
      if (who.status) {
        const all = await paystack<Held[]>("GET", `/subscription?customer=${who.data.id}&perPage=100`);
        if (!all.status && !all.missing) return false;
        for (const s of all.status ? all.data : []) if (s.subscription_code && isOurs(s.plan)) found.set(s.subscription_code, s);
      }
    }
    // The one we wrote down, whatever it is on.
    if (row.paystack_subscription && !found.has(row.paystack_subscription)) {
      const one = await paystack<Held>("GET", `/subscription/${encodeURIComponent(row.paystack_subscription)}`);
      if (!one.status && !one.missing) return false;
      if (one.status) found.set(row.paystack_subscription, one.data);
    }

    for (const [code, s] of found) {
      if (OVER.has(s.status ?? "")) continue;
      const token = s.email_token ?? (await paystack<Held>("GET", `/subscription/${encodeURIComponent(code)}`)).data?.email_token;
      if ((await paystack("POST", "/subscription/disable", { code, token })).status) continue;
      // Refused. Fine if it had ended by itself in the meantime, and only then.
      const now = await paystack<Held>("GET", `/subscription/${encodeURIComponent(code)}`);
      if (!OVER.has(now.data?.status ?? "")) return false;
    }
    return true;
  } catch (e) {
    console.error("could not end a website subscription", e);
    return false;
  }
}

/**
 * When a website subscription is charged next, as Paystack has it: `next` is
 * null once it has been cancelled. Null altogether when Paystack can't say.
 *
 * For the words on /pro, which were read off our own row: that keeps Pro on
 * GRACE_DAYS past the day the money is taken, and says nothing about a
 * subscription that was cancelled and is running out.
 */
export async function renewalOf(subscription: string): Promise<{ next: Date | null } | null> {
  const s = await paystack<Held & { next_payment_date?: string | null }>("GET", `/subscription/${encodeURIComponent(subscription)}`).catch(() => null);
  if (!s?.status) return null;
  return { next: OVER.has(s.data.status ?? "") || !s.data.next_payment_date ? null : new Date(s.data.next_payment_date) };
}

/** The last day somebody has paid for, from the date on our row. */
export const paidUntil = (expiresAt: string) => addDays(new Date(expiresAt), -GRACE_DAYS);

/**
 * The account a Paystack customer pays for: from the payment's metadata, else
 * by the code kept from their first payment, which is all that a renewal has.
 * Null means nobody. Throws when the database can't say, which is not the same.
 */
export async function userForCustomer(customerCode: string | null | undefined, metadataUser: unknown, subscription?: string | null): Promise<string | null> {
  if (typeof metadataUser === "string" && /^[0-9a-f-]{36}$/i.test(metadataUser)) return metadataUser;
  if (!customerCode) return null;
  const { data, error } = await createServiceClient()
    .from("entitlements")
    .select("user_id, paystack_subscription")
    .eq("paystack_customer", customerCode)
    .order("updated_at", { ascending: false })
    .limit(5);
  if (error) throw error;
  // To Paystack a customer is an email address, and one that changed hands is two accounts here: the one with this subscription, or the latest.
  const rows = (data ?? []) as { user_id: string; paystack_subscription: string | null }[];
  return (rows.find((r) => subscription && r.paystack_subscription === subscription) ?? rows[0])?.user_id ?? null;
}
