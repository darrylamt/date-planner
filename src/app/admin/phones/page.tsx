import { PhoneReview, type PhoneRow } from "@/components/admin/PhoneReview";
import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { phoneToCheck, type PhoneBits } from "@/lib/phoneCheck";

export const dynamic = "force-dynamic";

interface Row extends PhoneBits {
  id: string;
  name: string;
  phone_approved_at: string | null;
  instagram_handle: string | null;
  google_maps_url: string | null;
  areas: { name: string; city: string | null } | null;
  venue_pull: { shown: number | null } | null;
}

const PRESSING = ["reported", "unapproved", "proposed", null];

/** Approval gate for the one field that gets dialled under our name. */
export default async function AdminPhonesPage() {
  const db = await adminDataClient();
  const venues = await fetchAllRows<Row>(
    (a, b) =>
      db
        .from("venues")
        .select("id, name, phone, phone_pending, phone_status, phone_approved_at, phone_report_count, instagram_handle, google_maps_url, areas(name, city), venue_pull(shown)")
        .or("phone.not.is.null,phone_pending.not.is.null")
        .order("id")
        .range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>
  );

  // The most pressing first, and then the places that turn up in the most plans.
  const shown = new Map(venues.map((v) => [v.id, Number(v.venue_pull?.shown ?? 0)]));
  const rows: PhoneRow[] = venues
    .filter((v) => v.phone || v.phone_pending)
    .map((v) => ({
      id: v.id,
      name: v.name,
      area: v.areas?.name ?? "",
      town: v.areas?.city || "Accra",
      live: v.phone || null,
      pending: v.phone_status === "rejected" ? null : v.phone_pending || null,
      approved: Boolean(v.phone_approved_at),
      why: phoneToCheck(v),
      reports: v.phone_report_count ?? 0,
      instagram: v.instagram_handle,
      maps: v.google_maps_url,
    }))
    .filter((r) => r.live || r.pending)
    .sort((a, b) => PRESSING.indexOf(a.why) - PRESSING.indexOf(b.why) || shown.get(b.id)! - shown.get(a.id)! || a.name.localeCompare(b.name));

  return <PhoneReview rows={rows} />;
}
