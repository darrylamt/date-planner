import { allow } from "./rateLimit";
import { sendExpoPush, tokensForUsers } from "./pushServer";
import { createServiceClient } from "./supabase/server";

/**
 * When something stops that only the owner can mend.
 *
 * On 26 Dec 2026 the Anthropic credit ran out. Durobot told people their
 * conversation had confused it and to start a new one, took one of their five
 * free messages for every try, and told nobody who could do anything about
 * it. A bill is the one fault no code can wait out, so it is recognised here
 * and said out loud: to the person asking, plainly, and to the owner's phone.
 */

/** Whether a failed model call was refused for want of credit, which retrying cannot fix. */
export function isOutOfCredit(e: unknown): boolean {
  const err = e as { status?: number; message?: string; error?: { error?: { type?: string; message?: string } } } | null;
  if (err?.status === 402) return true;
  return /credit balance is too low|billing_error/i.test(`${err?.error?.error?.type ?? ""} ${err?.error?.error?.message ?? ""} ${err?.message ?? ""}`);
}

/**
 * The account the owner's phone is signed in to. It is not an admin, and the
 * admin account has never had a phone, so a push to admins alone reached
 * nobody (26 Dec 2026).
 */
const OWNERS_PHONE = "72a1670c-6d4c-47e9-9944-2c45914e92b3";

/** Once in this long for one fault, however many people meet it. */
const QUIET_SECONDS = 6 * 3600;

/**
 * Tell the owner: a push to their phone and every admin's, and a line in
 * Admin, Issues.
 * Never throws, because it is only ever called while something else is
 * already going wrong. Await it: a serverless function may stop as soon as
 * it has replied.
 */
export async function alertOwner(fault: { key: string; title: string; body: string; area: "chat" | "plan" | "account" | "payment" | "other" }): Promise<void> {
  try {
    if (!(await allow(`alert:${fault.key}`, QUIET_SECONDS, 1))) return;
    const db = createServiceClient();
    const { data } = await db.from("profiles").select("id").eq("is_admin", true);
    const [tokens] = await Promise.all([
      tokensForUsers(db, [OWNERS_PHONE, ...((data ?? []) as { id: string }[]).map((p) => p.id)]),
      db.from("issue_reports").insert({ area: fault.area, message: `${fault.title}. ${fault.body}`, context: { screen: "server" }, status: "open" }),
    ]);
    await sendExpoPush([...tokens.values()].flat().map((to) => ({ to, title: fault.title, body: fault.body, data: { url: "/" } })));
  } catch (e) {
    console.error("could not alert the owner", fault.key, e);
  }
}

/** The one fault this was written for, said the same way wherever it is met first. */
export const alertOutOfCredit = (area: "chat" | "plan") =>
  alertOwner({
    key: "anthropic-credit",
    area,
    title: "Durobot is down: no Anthropic credit",
    body: "Add credit at console.anthropic.com, Plans & Billing. Plans still work, without their written descriptions.",
  });
