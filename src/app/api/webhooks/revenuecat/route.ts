import { NextResponse } from "next/server";
import { GROUP_ENTITLEMENT, planRuns, tellCovered } from "@/lib/rooms";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * The only thing in this product that may grant a paid tier.
 *
 * The app knows whether RevenueCat thinks somebody has paid, and uses that to
 * draw a screen. It is never allowed to unlock anything, because a client that
 * can tell the server it is pro is a paywall that a rooted phone talks its way
 * past. Apple tells RevenueCat, RevenueCat calls this, and this writes the
 * entitlements row that consume_chat_message reads.
 *
 * entitlements grants no INSERT or UPDATE to anybody signed in, so the service
 * role used here is the only writer that exists.
 */
export const dynamic = "force-dynamic";

/**
 * What each event means for access, and nothing more.
 *
 * Deliberately a small map rather than a switch on every RevenueCat event
 * type. New event types appear; an unknown one must leave the row alone rather
 * than fall through to a default that revokes somebody's subscription because
 * we had not heard of the event yet.
 */
const GRANTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "UNCANCELLATION",
  "NON_RENEWING_PURCHASE",
  "PRODUCT_CHANGE",
  "SUBSCRIPTION_EXTENDED",
]);

/**
 * Access ends now.
 *
 * SUBSCRIPTION_PAUSED was here and should not have been: RevenueCat sends it
 * when a pause is booked for the end of the period, which is still paid for.
 * The EXPIRATION that follows is what ends it (their docs, read 26 Dec 2026).
 */
const REVOKES = new Set(["EXPIRATION", "REFUND"]);

/**
 * Payment failed but they are not out yet.
 *
 * Grace is a real state rather than a courtesy: Apple retries a failed card
 * for days, and cutting somebody off mid-sentence over a card their bank
 * declined once is how a renewal becomes a cancellation.
 */
const GRACE = new Set(["BILLING_ISSUE"]);

interface RcEvent {
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  expiration_at_ms?: number | null;
  /** BILLING_ISSUE only: until when the store lets them keep it while it retries the card. */
  grace_period_expiration_at_ms?: number | null;
  entitlement_ids?: string[] | null;
  product_id?: string | null;
  store?: string;
  /** TRANSFER only: the ids the subscription left, and the ids it went to. */
  transferred_from?: string[] | null;
  transferred_to?: string[] | null;
}

/**
 * Whether an event is about the group plan (0123) rather than Pro.
 *
 * By its entitlement, or by its product for one that was made in the store
 * and not yet tied to an entitlement. Until groups, this file had one thing
 * to sell and gave Pro to every purchase whatever it was for.
 */
function isGroupPlan(event: RcEvent): boolean {
  return (event.entitlement_ids ?? []).includes(GROUP_ENTITLEMENT) || new RegExp(`(^|[._])${GROUP_ENTITLEMENT}`, "i").test(event.product_id ?? "");
}

export async function POST(req: Request) {
  /*
   * RevenueCat sends whatever Authorization header you configure on the
   * webhook. Checked before the body is read: this endpoint writes paid
   * access, and an unauthenticated caller must not even get as far as parsing.
   */
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (!secret) {
    console.error("REVENUECAT_WEBHOOK_SECRET is not set; refusing to process.");
    return NextResponse.json({ error: "Not configured." }, { status: 500 });
  }
  if (req.headers.get("authorization") !== secret) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }

  let event: RcEvent;
  try {
    const body = (await req.json()) as { event?: RcEvent };
    event = body.event ?? {};
  } catch {
    return NextResponse.json({ error: "Unreadable body." }, { status: 400 });
  }

  const type = event.type ?? "";

  /*
   * Before the id check, because a transfer names its users in two lists and
   * carries no app_user_id at all -- it would have been refused below as
   * misconfigured, which is how it was being dropped.
   */
  if (type === "TRANSFER") return transfer(event);

  /*
   * app_user_id is the Supabase user id, because the app configures RevenueCat
   * with exactly that and nothing else. If it is ever not a uuid, something
   * has been configured wrong and writing a row would be worse than failing.
   */
  const userId = event.app_user_id ?? event.original_app_user_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    console.error("revenuecat webhook: app_user_id is not a Supabase id", { type, userId });
    // 200 on purpose: retrying will not fix a misconfiguration, and RevenueCat
    // would keep redelivering it for days.
    return NextResponse.json({ ignored: "app_user_id is not a user id" });
  }

  const supabase = createServiceClient();
  if (isGroupPlan(event)) {
    const answer = await groupPlan(event, type, userId);
    // Pro as well only if RevenueCat says this product carries both.
    if (!answer.ok || !(event.entitlement_ids ?? []).includes("aduro_pro")) return answer;
  }

  /*
   * ── one event is not the whole account ────────────────────────────────
   * app_user_id is whatever the app told RevenueCat, and a modified app can
   * tell it anybody's id. So an event about one subscription must not undo
   * Pro the account holds for another reason: an admin grant, or a store
   * subscription that runs longer than the one this event is about.
   */
  const { data: existing, error: unread } = await supabase
    .from("entitlements")
    .select("tier, status, source, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  // Not the same as holding nothing (29 Dec 2026): an old subscription running out would take away Pro paid for on the website.
  if (unread) {
    console.error("revenuecat webhook: could not read the entitlement", { type, userId, error: unread });
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }
  const eventExpiry = event.expiration_at_ms ?? null;
  const heldExpiry = existing?.expires_at ? new Date(existing.expires_at).getTime() : null;
  const holdsPro = existing?.tier === "pro" && (existing.status === "active" || existing.status === "in_grace");
  const granted = holdsPro && existing?.source === "grant";
  // Longer by more than a day than the subscription this event describes.
  const holdsLonger = holdsPro && heldExpiry != null && eventExpiry != null && heldExpiry > eventExpiry + 86_400_000;

  if (granted) {
    return NextResponse.json({ ignored: "account holds an admin grant", type });
  }

  let patch: Record<string, unknown> | null = null;

  if (GRANTS.has(type)) {
    patch = {
      tier: "pro",
      status: "active",
      source: sourceFor(event.store),
      // Never shortens a longer subscription the account already holds.
      expires_at: holdsLonger ? existing!.expires_at : eventExpiry ? new Date(eventExpiry).toISOString() : null,
      rc_app_user_id: userId,
    };
  } else if (REVOKES.has(type) || GRACE.has(type)) {
    if (holdsLonger) return NextResponse.json({ ignored: "account holds a longer subscription", type });
    patch = REVOKES.has(type) ? { tier: "free", status: "expired", expires_at: null } : { status: "in_grace" };
  } else if (type === "CANCELLATION") {
    /*
     * Cancelled is not expired. They have turned off auto-renew and keep what
     * they paid for until the period ends; EXPIRATION arrives then and does
     * the actual revoking. Taking access away here would be charging somebody
     * for a month and giving them part of it -- and writing 'cancelled' did
     * exactly that, because the chat gate counts only active and in_grace.
     */
    return NextResponse.json({ ok: true, type, userId, unchanged: true });
  }

  if (!patch) {
    // TRANSFER, TEST, and anything invented after this was written. Leaving
    // the row untouched is the only safe response to an event we do not know.
    return NextResponse.json({ ignored: type });
  }

  const { error } = await supabase
    .from("entitlements")
    .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, {
      onConflict: "user_id",
    });

  if (error) {
    console.error("revenuecat webhook: could not write entitlement", { type, userId, error });
    // 500 so RevenueCat retries. A dropped grant is somebody who paid and
    // cannot use what they bought.
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, type, userId });
}

/**
 * The same rules as Pro, for the group plan and its own row
 * (group_subscriptions): a grant by hand is left alone, a longer subscription
 * is never shortened, and turning off renewal changes nothing until it ends.
 *
 * Its groups are told when it starts or stops, because a group nobody pays
 * for can only be read, and eleven people would otherwise find that out by
 * their messages failing.
 */
async function groupPlan(event: RcEvent, type: string, userId: string) {
  const supabase = createServiceClient();
  const { data, error: unread } = await supabase.from("group_subscriptions").select("status, source, expires_at").eq("user_id", userId).maybeSingle();
  if (unread) {
    console.error("revenuecat webhook: could not read the group plan", { type, userId, error: unread });
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }
  const held = data as { status: string; source: string | null; expires_at: string | null } | null;
  const ran = planRuns(held);
  if (ran && held?.source === "grant") return NextResponse.json({ ignored: "account holds an admin grant", type });

  const expiry = event.expiration_at_ms ?? null;
  const longer = ran && held?.expires_at != null && expiry != null && Date.parse(held.expires_at) > expiry + 86_400_000;
  const iso = (ms: number | null | undefined) => (ms == null ? null : new Date(ms).toISOString());

  let patch: { status: string; source?: string | null; product?: string | null; expires_at?: string | null } | null = null;
  if (GRANTS.has(type)) patch = { status: "active", source: sourceFor(event.store), product: event.product_id ?? null, expires_at: longer ? held!.expires_at : iso(expiry) };
  else if (longer && (REVOKES.has(type) || GRACE.has(type))) return NextResponse.json({ ignored: "account holds a longer subscription", type });
  else if (REVOKES.has(type)) patch = { status: "expired", expires_at: iso(expiry) ?? new Date().toISOString() };
  // The old end date has usually passed by now, and room_is_paid reads it: without the store's own grace date this would be no grace at all.
  else if (GRACE.has(type)) patch = { status: "in_grace", ...(event.grace_period_expiration_at_ms ? { expires_at: iso(event.grace_period_expiration_at_ms) } : {}) };
  if (!patch) return NextResponse.json({ ok: true, type, userId, unchanged: true });
  // Nothing to end, or to keep going while a card is retried, on an account that never had one.
  if (!held && patch.status !== "active") return NextResponse.json({ ignored: "no group plan on this account", type });

  const { error } = await supabase.from("group_subscriptions").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    console.error("revenuecat webhook: could not write a group plan", { type, userId, error });
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }
  const runs = planRuns({ status: patch.status, expires_at: patch.expires_at !== undefined ? patch.expires_at : (held?.expires_at ?? null) });
  if (runs !== ran) await tellCovered(supabase, userId, runs).catch((e) => console.error("could not tell a payer's groups", e));
  return NextResponse.json({ ok: true, type, userId, plan: "group" });
}

/**
 * RevenueCat's word for the store, in this schema's vocabulary.
 *
 * ── the bug this exists to prevent ──────────────────────────────────────
 * This wrote "app_store", and entitlements_source_check allows only
 * 'apple', 'stripe' and 'grant'. Every real purchase would have been
 * rejected by the constraint, returned 500, and been retried by RevenueCat
 * for days while the buyer stared at the paywall they had just paid to
 * remove. The revoke path wrote no source at all, so expiries worked
 * perfectly and the failure looked like nothing at all until somebody
 * actually bought something.
 *
 * ── why an unknown store writes null ────────────────────────────────────
 * Null, never a guess. `source` is nullable and only says where a purchase
 * came from; the constraint would reject an unrecognised string and take the
 * entire grant down with it. Losing the label is a reconciliation
 * inconvenience. Losing the grant is somebody who paid and cannot use what
 * they bought, which is the one outcome this endpoint exists to prevent.
 */
function sourceFor(store: string | undefined): string | null {
  switch (store) {
    case "APP_STORE":
    case "MAC_APP_STORE":
      return "apple";
    case "PLAY_STORE":
      return "play";
    case "STRIPE":
    case "RC_BILLING":
      return "stripe";
    default:
      return null;
  }
}

/**
 * Move a subscription to the account that now holds it.
 *
 * This is how somebody who bought Pro without an account keeps it once they
 * make one. App Review requires that buying not need registration (5.1.1(v)),
 * so the purchase lands on an account-less id; when they register, the app
 * syncs the receipt under the new id and RevenueCat sends this.
 *
 * Only store purchases move. A grant is a person's decision about one
 * account, has no receipt behind it, and should not follow a device.
 *
 * The event does not say what was bought, so both are moved: Pro, and the
 * group plan. The groups themselves stay with the people in them; whoever
 * holds the plan now can take over paying for one they are in.
 */
async function transfer(event: RcEvent) {
  const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
  const from = (event.transferred_from ?? []).filter(isId);
  const to = (event.transferred_to ?? []).filter(isId);
  if (!from.length || !to.length) {
    return NextResponse.json({ ignored: "transfer without user ids" });
  }

  const supabase = createServiceClient();
  if (!(await transferGroupPlan(supabase, from, to))) return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  const { data: rows, error } = await supabase
    .from("entitlements")
    .select("user_id, tier, status, source, expires_at")
    .in("user_id", from)
    .eq("tier", "pro")
    .in("source", ["apple", "play", "stripe"]);

  if (error) {
    console.error("revenuecat webhook: could not read the transfer source", error);
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }

  // The longest-lived subscription wins if more than one account held one.
  const held = ((rows ?? []) as { expires_at: string | null; status: string; source: string }[]).sort(
    (a, b) => new Date(b.expires_at ?? 0).getTime() - new Date(a.expires_at ?? 0).getTime()
  )[0];
  if (!held) return NextResponse.json({ ok: true, type: "TRANSFER", moved: 0 });

  // A destination that already holds a grant, or a subscription running
  // longer than the one being moved, keeps what it has.
  const { data: dest, error: unread } = await supabase
    .from("entitlements")
    .select("user_id, tier, status, source, expires_at")
    .in("user_id", to);
  if (unread) {
    console.error("revenuecat webhook: could not read who the transfer is to", unread);
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }
  const heldUntil = new Date(held.expires_at ?? 0).getTime();
  const keeps = new Set(
    ((dest ?? []) as { user_id: string; tier: string; status: string; source: string | null; expires_at: string | null }[])
      .filter(
        (d) =>
          d.tier === "pro" &&
          (d.status === "active" || d.status === "in_grace") &&
          (d.source === "grant" || d.expires_at == null || new Date(d.expires_at).getTime() > heldUntil)
      )
      .map((d) => d.user_id)
  );
  const targets = to.filter((id) => !keeps.has(id));

  const now = new Date().toISOString();
  const { error: grantError } = targets.length ? await supabase.from("entitlements").upsert(
    targets.map((userId) => ({
      user_id: userId,
      tier: "pro",
      status: held.status,
      source: held.source,
      expires_at: held.expires_at,
      rc_app_user_id: userId,
      updated_at: now,
    })),
    { onConflict: "user_id" }
  ) : { error: null };
  if (grantError) {
    console.error("revenuecat webhook: could not grant the transfer", grantError);
    return NextResponse.json({ error: "Could not record that." }, { status: 500 });
  }

  // Taken off the old id only after the new one has it, so a failure halfway
  // leaves the subscription on both rather than on neither.
  await supabase
    .from("entitlements")
    .update({ tier: "free", status: "expired", expires_at: null, updated_at: now })
    .in("user_id", from)
    .in("source", ["apple", "play", "stripe"]);

  return NextResponse.json({ ok: true, type: "TRANSFER", moved: targets.length });
}

/** The group plan's half of a transfer. False when it could not be written, so RevenueCat sends it again. */
async function transferGroupPlan(supabase: ReturnType<typeof createServiceClient>, from: string[], to: string[]): Promise<boolean> {
  type Held = { user_id: string; status: string; source: string | null; product: string | null; expires_at: string | null };
  const { data, error } = await supabase.from("group_subscriptions").select("user_id, status, source, product, expires_at").in("user_id", [...from, ...to]);
  if (error) {
    console.error("revenuecat webhook: could not read the group plans to transfer", error);
    return false;
  }
  const rows = (data ?? []) as Held[];
  const until = (r: Held) => (r.expires_at ? Date.parse(r.expires_at) : Infinity);
  const bought = rows.filter((r) => from.includes(r.user_id) && planRuns(r) && ["apple", "play", "stripe"].includes(r.source ?? ""));
  const moved = [...bought].sort((a, b) => until(b) - until(a))[0];
  if (!moved) return true;
  const now = new Date().toISOString();
  const keeps = new Set(rows.filter((r) => to.includes(r.user_id) && planRuns(r) && (r.source === "grant" || until(r) > until(moved))).map((r) => r.user_id));
  const targets = to.filter((id) => !keeps.has(id));
  if (targets.length) {
    const { error: unsaved } = await supabase.from("group_subscriptions").upsert(
      targets.map((user_id) => ({ user_id, status: moved.status, source: moved.source, product: moved.product, expires_at: moved.expires_at, updated_at: now })),
      { onConflict: "user_id" },
    );
    if (unsaved) {
      console.error("revenuecat webhook: could not transfer a group plan", unsaved);
      return false;
    }
  }
  // The new account has it before the old one loses it, as with Pro. An id in both lists keeps it.
  const leaving = bought.map((r) => r.user_id).filter((id) => !to.includes(id));
  if (leaving.length) await supabase.from("group_subscriptions").update({ status: "expired", expires_at: now, updated_at: now }).in("user_id", leaving);
  for (const id of leaving) await tellCovered(supabase, id, false).catch(() => undefined);
  for (const id of targets) if (!rows.some((r) => r.user_id === id && planRuns(r))) await tellCovered(supabase, id, true).catch(() => undefined);
  return true;
}
