import { adminDataClient } from "@/lib/adminAuth";
import { VenueLogins, type LoginRow } from "@/components/admin/VenueLogins";

export const dynamic = "force-dynamic";

/** Venues with a login of their own (0038), and their Portal Pro (0094). */
export default async function AdminVenueLoginsPage() {
  const db = await adminDataClient();
  const [{ data: links }, { data: pro }] = await Promise.all([
    db.from("venue_users").select("id, user_id, username, venue_id, created_at, venues(name, areas(name))").order("created_at", { ascending: false }),
    // Null before 0094: every venue then shows without it.
    db.from("venue_pro").select("venue_id, until"),
  ]);
  const until = new Map(((pro ?? []) as { venue_id: string; until: string }[]).map((p) => [p.venue_id, p.until]));

  type Link = { id: string; user_id: string; username: string; venue_id: string; created_at: string; venues: { name: string; areas: { name: string } | null } | null };
  const rows: LoginRow[] = ((links ?? []) as unknown as Link[]).map((l) => ({
    id: l.id,
    user_id: l.user_id,
    username: l.username,
    venue_id: l.venue_id,
    venue: l.venues?.name ?? "A venue no longer listed",
    area: l.venues?.areas?.name ?? "",
    created_at: l.created_at,
    pro: until.get(l.venue_id) ?? null,
  }));
  return <VenueLogins rows={rows} />;
}
