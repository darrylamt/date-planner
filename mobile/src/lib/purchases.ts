import { Platform } from "react-native";
import { nativeOptional } from "./nativeOptional";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ensureSession } from "./useAuth";
import { supabase } from "./supabase";

/**
 * Buying, restoring, and knowing whether somebody has paid.
 *
 * ── the module is optional, and that is load-bearing ────────────────────
 * react-native-purchases is native, and native code does not ship over the
 * air. Every build already on a phone will receive this JavaScript and find no
 * native side, so importing it directly would throw on the first render of the
 * paywall. nativeOptional turns that into null and the paywall says the store
 * is unreachable, which is true.
 *
 * ── the app never decides who is pro ────────────────────────────────────
 * RevenueCat tells this app what it has, and the app uses that to draw a
 * screen. It does not use it to unlock anything. The gate is consumeMessage on
 * the server, reading the entitlements table, written only by the webhook.
 * Anything else would be a paywall a rooted phone can lie its way past.
 */
const Purchases = nativeOptional<typeof import("react-native-purchases")>(() =>
  require("react-native-purchases")
);

/**
 * The entitlement identifier configured in RevenueCat. Not the product id.
 *
 * It has to match the dashboard exactly. This read "pro" while RevenueCat had
 * "aduro_pro", which is the quietest possible failure: the purchase goes
 * through, Apple takes the money, the webhook writes the entitlement row, and
 * the app looks for a key that is not in the customer info and shows the
 * paywall again to somebody who has just paid.
 */
const ENTITLEMENT = "aduro_pro";
/**
 * The group plan (groups, 26 Dec 2026): one person pays and everybody in the
 * group writes. Its own entitlement, and its own offering of the same name,
 * so buying it never unlocks Pro and Pro never unlocks it. The server spells
 * it the same (src/lib/rooms.ts).
 */
const GROUP_ENTITLEMENT = "duro_group";
/** What there is to buy. */
export type Product = "pro" | "group";
const entitlementOf = (product: Product) => (product === "group" ? GROUP_ENTITLEMENT : ENTITLEMENT);
/** INTRO_ELIGIBILITY_STATUS_ELIGIBLE, written out because the module is loaded optionally. */
const ELIGIBLE = 2;

/**
 * Public, and safe to ship in the bundle.
 *
 * RevenueCat's SDK keys are scoped to reading offerings and making purchases
 * as the signed-in app user; the secret key that can grant entitlements lives
 * on the server and is not here.
 *
 * One key per store: RevenueCat gives the Play Store app its own (goog_...),
 * and the App Store key does nothing on Android. Without the Android key the
 * store is simply unavailable there, as on a build without the module.
 */
const API_KEY =
  (Platform.OS === "android"
    ? process.env.EXPO_PUBLIC_REVENUECAT_KEY_ANDROID
    : process.env.EXPO_PUBLIC_REVENUECAT_KEY) ?? "";

export function purchasesAvailable(): boolean {
  return Purchases !== null && API_KEY !== "";
}

let configuredFor: string | null = null;

/** Where the id of an account-less buyer is remembered across launches. */
const ANONYMOUS_BUYER = "aduro.purchases.anonymousId";

/**
 * Point RevenueCat at the Supabase user, so a purchase lands on the right row.
 *
 * The app user id is the Supabase id and nothing else: it is what the webhook
 * matches on. Somebody who has not registered is given an account-less
 * Supabase id first (see ensureSession), because App Review requires that Pro
 * can be bought without registering -- guideline 5.1.1(v) -- and a
 * RevenueCat-generated anonymous id would be one the webhook could never
 * match to a row.
 */
export async function configurePurchases(): Promise<void> {
  if (!Purchases || !API_KEY) return;
  const userId = await ensureSession();
  if (userId) await identify(userId);
}

async function identify(userId: string): Promise<void> {
  if (!Purchases || configuredFor === userId) return;
  try {
    /*
     * configure once, logIn after. RevenueCat allows one configure per launch;
     * a second one for a different user was silently ignored, which would have
     * left a newly registered person's purchases landing on the id they had
     * before they registered.
     */
    if (configuredFor === null) Purchases.default.configure({ apiKey: API_KEY, appUserID: userId });
    else await Purchases.default.logIn(userId);
    configuredFor = userId;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.is_anonymous) await AsyncStorage.setItem(ANONYMOUS_BUYER, userId).catch(() => undefined);
  } catch {
    // A store that will not configure is a paywall that says so, not a crash.
  }
}

/**
 * Bring a subscription bought without an account across to the new one.
 *
 * Called once somebody registers or signs in. Syncing posts the device's
 * receipt under the new id, and RevenueCat moves the subscription from the
 * account-less id to it and tells the webhook with a TRANSFER event. Sync
 * rather than restore, because restore can raise an App Store sign-in prompt
 * that nobody asked for.
 *
 * Only when the device really did have an account-less buyer, so signing in
 * on a shared iPad does not quietly move somebody else's subscription.
 */
export async function adoptPurchases(): Promise<void> {
  if (!Purchases || !API_KEY) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return;

  const previous = await AsyncStorage.getItem(ANONYMOUS_BUYER).catch(() => null);
  await identify(user.id);
  if (previous && previous !== user.id) {
    try {
      await Purchases.default.syncPurchases();
    } catch {
      // Restore Purchases on the paywall does the same thing by hand.
    }
    await AsyncStorage.removeItem(ANONYMOUS_BUYER).catch(() => undefined);
  }
}

/** One length of a plan: a month of it, a year of it. */
export interface Offer {
  /** "Yearly", "Monthly": what to call it beside the others. */
  name: string;
  /** What the store says it costs, already in the viewer's currency. */
  priceString: string;
  /** "month", "3 months": for the renewal sentence, after "per". */
  period: string;
  /** The same beside a price: "a month", "every 3 months". */
  each: string;
  /** What it comes to by the month, as the store writes it. Null for a month or less. An aside: what is charged is priceString. */
  perMonth: string | null;
  /** How much less it is than paying by the month for as long, in whole percent. Null with no monthly plan beside it. */
  saves: number | null;
  /** Days of free trial, 0 when there is none. Shown before the price. */
  trialDays: number;
  /**
   * A cheaper start that is not free: "$3.99 for the first month". Null when
   * there is none, or when this Apple ID has already used it, which is when
   * Apple's sheet shows the full price instead.
   */
  intro: { priceString: string; span: string } | null;
  /** Handed straight back to purchase(); never reconstructed. */
  raw: unknown;
}

/** The lengths a store sells, which it writes as ISO periods. */
const LENGTHS: Record<string, { name: string; period: string; months: number }> = {
  P1W: { name: "Weekly", period: "week", months: 0.25 },
  P1M: { name: "Monthly", period: "month", months: 1 },
  P2M: { name: "Every 2 months", period: "2 months", months: 2 },
  P3M: { name: "Every 3 months", period: "3 months", months: 3 },
  P6M: { name: "Every 6 months", period: "6 months", months: 6 },
  P1Y: { name: "Yearly", period: "year", months: 12 },
};
/** Two of them can be written another way. */
const ALSO: Record<string, string> = { P7D: "P1W", P12M: "P1Y" };
const lengthOf = (iso: string | null | undefined) => LENGTHS[ALSO[iso ?? ""] ?? iso ?? ""] ?? LENGTHS.P1M;

/**
 * What is on sale, as the store describes it: every length of the plan,
 * longest first. Empty when there is nothing to sell, or no reaching the store.
 *
 * Never a hardcoded price. App Review rejects a paywall showing a figure that
 * disagrees with the store, and it would disagree the moment anybody opened it
 * outside Ghana or the price changed.
 *
 * Until 27 Dec 2026 only the first package in RevenueCat's list was read, so
 * phones that have not updated still show that one alone: keep Monthly at the
 * top of the list there. This puts them in order itself.
 */
export async function fetchOffers(of: Product = "pro"): Promise<Offer[]> {
  if (!Purchases || !API_KEY) return [];

  try {
    const offerings = await Purchases.default.getOfferings();
    // Pro is the current offering; the group plan is asked for by name, and is not there until it is on sale.
    const packages = (of === "group" ? offerings.all?.[GROUP_ENTITLEMENT] : offerings.current)?.availablePackages ?? [];
    const plans = packages
      .map((pkg) => ({ pkg, product: pkg.product, length: lengthOf(pkg.product.subscriptionPeriod) }))
      // One of each length, the first listed: two monthly plans would be a slip in the dashboard, not a choice.
      .filter((p, i, all) => all.findIndex((q) => q.length === p.length) === i)
      .sort((a, b) => b.length.months - a.length.months);

    /*
     * Whatever the paywall says must be what Apple's sheet then says. With an
     * introductory offer on the product, the sheet showed "$3.99 for the
     * first month" under a paywall promising $4.99, because a paid offer was
     * left out here. And an offer is only Apple's to give once: somebody who
     * has used it is charged the full price, so it is shown only to an Apple
     * ID that is still eligible. Unknown counts as not, so a doubt shows the
     * regular price, never a cheaper one that would not be charged.
     */
    const started = plans.filter((p) => p.product.introPrice).map((p) => p.product.identifier);
    const eligible = started.length ? await Purchases.default.checkTrialOrIntroductoryPriceEligibility(started).catch(() => null) : null;
    const monthly = plans.find((p) => p.length === LENGTHS.P1M)?.product.price;

    return plans.map(({ pkg, product, length }) => {
      const intro = eligible?.[product.identifier]?.status === ELIGIBLE ? product.introPrice : null;
      // A free start is a trial; a cheaper one is an offer, said as one.
      const free = intro != null && Number(intro.price ?? -1) === 0;
      // Rounded down, never up: "Save 50%" over 49.9% would be a claim that isn't true.
      const less = monthly && length.months > 1 ? Math.floor((1 - product.price / (monthly * length.months)) * 100 + 1e-6) : 0;
      return {
        name: length.name,
        priceString: product.priceString,
        period: length.period,
        each: /^\d/.test(length.period) ? `every ${length.period}` : `a ${length.period}`,
        perMonth: length.months > 1 ? (product.pricePerMonthString ?? null) : null,
        saves: less > 0 ? less : null,
        trialDays: free ? daysIn(intro.periodUnit, intro.periodNumberOfUnits) : 0,
        intro:
          intro && !free && intro.priceString
            ? { priceString: intro.priceString, span: introSpan(intro.periodUnit, (intro.periodNumberOfUnits ?? 1) * (intro.cycles ?? 1)) }
            : null,
        raw: pkg,
      };
    });
  } catch {
    return [];
  }
}

/** "7 days", "1 day". */
export const daysOf = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/**
 * What will be charged, in the order it happens: "7 days free, then $23.99
 * per year". In words beside every button that buys, because App Review looks
 * for the length and the price there without a tap (3.1.2).
 */
export function termsOf(o: Offer): string {
  const then = `${o.priceString} per ${o.period}`;
  if (o.trialDays > 0) return `${daysOf(o.trialDays)} free, then ${then}`;
  return o.intro ? `${o.intro.priceString} for the first ${o.intro.span}, then ${then}` : then;
}

export type PurchaseResult = "bought" | "cancelled" | "failed" | "unavailable";

export async function purchase(offer: Offer, of: Product = "pro"): Promise<PurchaseResult> {
  if (!Purchases) return "unavailable";
  try {
    const { customerInfo } = await Purchases.default.purchasePackage(
      offer.raw as Parameters<typeof Purchases.default.purchasePackage>[0]
    );
    return customerInfo.entitlements.active[entitlementOf(of)] ? "bought" : "failed";
  } catch (e) {
    // A cancellation is not an error and must not be reported as one.
    return (e as { userCancelled?: boolean })?.userCancelled ? "cancelled" : "failed";
  }
}

/**
 * Restore Purchases.
 *
 * App Review requires this on any paywall, and not as a formality: somebody
 * who reinstalls or changes phone has already paid, and without this their
 * subscription is invisible to the app.
 */
export async function restore(of: Product = "pro"): Promise<"restored" | "nothing" | "failed"> {
  if (!Purchases) return "failed";
  try {
    const info = await Purchases.default.restorePurchases();
    return info.entitlements.active[entitlementOf(of)] ? "restored" : "nothing";
  } catch {
    return "failed";
  }
}

function daysIn(unit: string | undefined, count: number | undefined): number {
  const n = Number(count ?? 0);
  switch (unit) {
    case "DAY":
      return n;
    case "WEEK":
      return n * 7;
    case "MONTH":
      return n * 30;
    case "YEAR":
      return n * 365;
    default:
      return 0;
  }
}

/** How long a cheaper start lasts, for "for the first month" or "for the first 3 months". */
function introSpan(unit: string | undefined, count: number): string {
  const word = { DAY: "day", WEEK: "week", MONTH: "month", YEAR: "year" }[unit ?? "MONTH"] ?? "month";
  return count === 1 ? word : `${count} ${word}s`;
}

/** What Apple says about a subscription, for the subscribed page. */
export interface Membership {
  /** False once it has been cancelled: it runs to `until` and stops. */
  renews: boolean;
  until: Date | null;
  /** In a free trial or a cheaper first period. */
  intro: boolean;
  /** Apple could not take the last payment and is retrying. */
  billingIssue: boolean;
}

/** The day a plan renews or runs out. With the year when it is not this one: a yearly plan's day is a year away. */
export const renewalDay = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });

/**
 * When the subscription renews, or ends if cancelled. Null when it cannot be
 * known here: no module, no network, or Pro granted on the account rather
 * than bought (an admin grant has no renewal to speak of).
 */
export async function membership(of: Product = "pro"): Promise<Membership | null> {
  if (!purchasesAvailable() || !Purchases) return null;
  try {
    await configurePurchases();
    const info = await Purchases.default.getCustomerInfo();
    const e = info.entitlements.active[entitlementOf(of)];
    if (!e) return null;
    const period = String(e.periodType ?? "").toUpperCase();
    return {
      renews: Boolean(e.willRenew),
      until: e.expirationDate ? new Date(e.expirationDate) : null,
      intro: period === "TRIAL" || period === "INTRO",
      billingIssue: Boolean(e.billingIssueDetectedAt),
    };
  } catch {
    return null;
  }
}
