import { NextResponse } from "next/server";
import { endPaystackSubscriptions } from "@/lib/paystack";
import { leavingGroups } from "@/lib/rooms";
import { createServiceClient, getCaller } from "@/lib/supabase/server";

/**
 * Delete the signed-in account and everything tied to it.
 *
 * Required by App Store guideline 5.1.1(v): an app that lets someone create an
 * account has to let them delete it from inside the app, not by emailing
 * support. Submitting without this is a rejection.
 *
 * Only ever deletes the caller's own account. The id comes from their session,
 * never from the request body, so there is no id to tamper with.
 *
 * What goes: the auth user, which cascades to their profile, their saved
 * plans, and everything they wrote or voted in a group. What stays: venue reports and reservation requests, whose foreign
 * keys null out instead. Those describe a venue rather than a person, and a
 * report that a place has closed is still true after its reporter leaves.
 *
 * And what they pay for on the website stops first (27 Dec 2026). If it can't
 * be stopped, nothing is deleted: without the account they would go on being
 * charged with no way to sign in and cancel. A subscription bought in a store
 * is the store's, and the app says so before asking.
 */
export const maxDuration = 30;

export async function POST(req: Request) {
  // Cookie from the website, bearer from the app; see getCaller.
  const userId = (await getCaller(req))?.id ?? null;

  if (!userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const couldNot = "Could not delete the account. Try again shortly.";
  try {
    if (!(await endPaystackSubscriptions(userId))) {
      // No mention of where it was bought: the iPhone app shows this.
      const message = "We couldn't stop your subscription just now, so nothing has been deleted. Try again in a minute, or write to support@duroplans.com.";
      return NextResponse.json({ error: message, reason: "subscription" }, { status: 502 });
    }
  } catch (e) {
    console.error("could not read what an account pays for before deleting it", e);
    return NextResponse.json({ error: couldNot }, { status: 500 });
  }

  // Removing an auth user is an admin operation, so it needs the service key
  // rather than the caller's own token.
  const admin = createServiceClient();
  const tidyGroups = await leavingGroups(admin, userId).catch(() => null);
  const { error } = await admin.auth.admin.deleteUser(userId);

  if (error) {
    console.error("account deletion failed", error);
    return NextResponse.json(
      { error: couldNot },
      { status: 500 }
    );
  }

  // The account is gone either way: a group left untidy is not a reason to say it is not.
  await tidyGroups?.().catch((e) => console.error("could not tidy the groups of a deleted account", e));

  return NextResponse.json({ ok: true });
}
