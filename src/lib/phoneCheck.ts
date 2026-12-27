/**
 * Which numbers somebody still has to look at. The app dials whatever is in
 * `phone`, whatever its status says, so there are two kinds: one proposed and
 * waiting, and one live that nobody approved.
 *
 * The page used to go by phone_status alone. Scripts that found numbers saved
 * them without it, and on 27 Dec 2026 that hid 244 proposals and 16 live
 * numbers nobody had checked, beside the 73 it listed.
 */
export interface PhoneBits {
  phone: string | null;
  phone_pending: string | null;
  phone_status: string | null;
  phone_report_count: number | null;
}

/** Why it needs a look, the most pressing first, or null when it doesn't. */
export function phoneToCheck(v: PhoneBits): "reported" | "unapproved" | "proposed" | null {
  if (v.phone && (v.phone_report_count ?? 0) > 0) return "reported";
  if (v.phone_pending && v.phone_status !== "rejected") return "proposed";
  if (v.phone && v.phone_status !== "approved") return "unapproved";
  return null;
}

/** The same rule for the database to count by, reports aside: they have a count of their own. */
export const PHONES_TO_CHECK = 'and(phone_pending.not.is.null,phone_pending.neq."",phone_status.neq.rejected),and(phone.not.is.null,phone.neq."",phone_status.neq.approved)';

/** Digits alone, with a Ghana number written from home (024…) made whole: how two are told to be the same. */
export const phoneDigits = (n: string | null | undefined) => {
  const d = (n ?? "").replace(/\D/g, "");
  return d.startsWith("0") && !d.startsWith("00") && d.length === 10 ? `233${d.slice(1)}` : d;
};

/** A mobile in Ghana, so it may be on WhatsApp: 02… and 05…, never a landline's 03…. */
export const isMobile = (n: string | null | undefined) => /^233[25]\d{8}$/.test(phoneDigits(n));
