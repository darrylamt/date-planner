import { ReservationsManager, type TableAsked } from "@/components/admin/ReservationsManager";
import { dateLabel, dayLabel, todayIso } from "@/components/admin/dates";
import { adminDataClient } from "@/lib/adminAuth";
import type { ReservationRequest } from "@/lib/types";

export const dynamic = "force-dynamic";

/** "6:30 PM" and "18:30" are both 6:30pm: a plan writes one, Durobot the other. */
function timeWords(t: string) {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?$/i);
  if (!m) return t;
  const hour = Number(m[1]);
  return `${hour % 12 || 12}${m[2] === "00" ? "" : `:${m[2]}`}${m[3]?.toLowerCase() ?? (hour >= 12 ? "pm" : "am")}`;
}

/** Tables people asked for. They message or ring the venue themselves, so this is the record of it. */
export default async function AdminReservationsPage() {
  const db = await adminDataClient();
  const { data, error } = await db
    .from("reservation_requests")
    .select("id, venue_id, venue_name, plan_slug, party_size, reservation_date, arrival_time, guest_name, status, channel, created_at")
    .order("reservation_date", { ascending: false })
    .limit(500);
  if (error) throw error;

  const today = todayIso();
  const rows = ((data ?? []) as Omit<ReservationRequest, "user_id">[]).map(
    (r): TableAsked => ({
      id: r.id,
      venueId: r.venue_id,
      venue: r.venue_name,
      when: `${dayLabel(r.reservation_date)}, ${timeWords(r.arrival_time)}`,
      over: r.reservation_date < today,
      people: r.party_size,
      guest: r.guest_name?.trim() || null,
      asked: `${dateLabel(r.created_at)}${r.channel === "chat" ? ", in Durobot" : r.plan_slug ? ", from a plan" : ""}`,
      status: r.status,
    })
  );
  // Tonight's before next month's, and then the latest of those that are over.
  return <ReservationsManager rows={[...rows.filter((r) => !r.over).reverse(), ...rows.filter((r) => r.over)]} />;
}
