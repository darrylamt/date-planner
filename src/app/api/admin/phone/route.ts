import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";

/**
 * Approve or reject a phone number.
 *
 * The only path by which a proposed number becomes dialable. Everything else, CSV
 * import, the ingest tool, an admin edit, the verifier, can only ever write
 * `phone_pending`, because the reservation flow hands a user to this number
 * over WhatsApp with a message signed "sent via Duro". A hijacked listing
 * that propagates automatically would be fraud committed under our name.
 */
const bodySchema = z.object({
  venueId: z.string().uuid(),
  action: z.enum(["approve", "reject", "clear"]),
  /** The number that was on the screen: what is approved is what was looked at, or nothing is. */
  number: z.string().max(60),
});

const bad = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const { supabase, userId } = gate;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid request.", 400);
  const { venueId, action, number } = parsed.data;

  const { data: venue, error: readError } = await supabase
    .from("venues")
    .select("phone, phone_pending, phone_approved_at")
    .eq("id", venueId)
    .maybeSingle<{ phone: string | null; phone_pending: string | null; phone_approved_at: string | null }>();

  /*
   * A failed read and a missing row are different problems and used to give
   * the same answer. This route spent a while reporting "Venue not found" for
   * every approval while the real cause was a permission error on
   * phone_pending, and swallowing the error is what hid it.
   */
  if (readError) {
    console.error("phone read failed", readError);
    return bad("Could not read the venue.", 500);
  }
  if (!venue) return bad("Venue not found.", 404);

  // A proposal is dealt with before the number that is live. Taking one off is always about the live one.
  const about = action === "clear" ? venue.phone : venue.phone_pending || venue.phone;
  if (!about) return bad("There is no number here any more. Reload the page.", 409);
  if (about !== number) return bad("The number has changed since this page was opened. Reload it and look again.", 409);

  /** Nobody has questioned a number that was just approved, or that has gone. */
  const settled = { phone_reported_at: null, phone_report_count: 0 };
  const change =
    action === "approve"
      ? { phone: about, phone_pending: null, phone_status: "approved", phone_approved_at: new Date().toISOString(), phone_approved_by: userId, ...settled }
      : action === "clear"
        ? // Off at once, and back in the queue: used when a number is questioned and nobody has checked it
          // yet. Costs us a booking; the alternative costs someone their money.
          { phone: null, phone_pending: about, phone_status: "pending", phone_source: "withdrawn after report, needs re-checking", phone_approved_at: null, phone_approved_by: null, ...settled }
        : venue.phone_pending
          ? // Only the proposal goes. The number it would have replaced is still live, and still approved if it was.
            { phone_pending: null, phone_status: venue.phone && venue.phone_approved_at ? "approved" : "rejected" }
          : { phone: null, phone_status: "rejected", phone_approved_at: null, phone_approved_by: null, ...settled };

  /*
   * An update that matched nothing is not a success, and without the select
   * it was indistinguishable from one: PostgREST answers 204 either way, so
   * a write blocked at the database returned ok and the screen painted a
   * green "Approved" over a number that never went live. On the one field
   * where being wrong is fraud under our name, saying "done" on no evidence
   * is the wrong default. Taking one off is the safety valve, so a silent
   * no-op there would be the worst of the three.
   */
  const { data: updated, error } = await supabase.from("venues").update(change).eq("id", venueId).select("id");
  if (error) {
    console.error(`phone ${action} failed`, error);
    return bad("That didn't save. Try again.", 500);
  }
  if (!updated?.length) return bad(action === "approve" ? "Nothing was written. Reload and try again." : "Nothing was written. The number may still be live: reload and check.", 409);
  return NextResponse.json({ ok: true });
}
