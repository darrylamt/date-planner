import { adminDataClient } from "@/lib/adminAuth";
import { PlannerLogins, type PlannerRow } from "@/components/admin/PlannerLogins";
import { todayIso } from "@/components/admin/dates";

export const dynamic = "force-dynamic";

/** Event planners: their logins, and how busy each one is. */
export default async function AdminPlannersPage() {
  const db = await adminDataClient();
  const [{ data: planners }, { data: links }, { data: nights }] = await Promise.all([
    db.from("event_planners").select("user_id, username, display_name, contact_phone, is_active").order("created_at", { ascending: false }),
    /*
     * The links are counted, not joined to the places: a place an admin gave
     * the same account by hand counts too, which is the honest answer to
     * what the account reaches.
     */
    db.from("venue_users").select("user_id"),
    db.from("events").select("created_by").eq("is_active", true).gte("event_date", todayIso()).not("created_by", "is", null),
  ]);

  const tally = (ids: (string | null)[]) => {
    const n = new Map<string, number>();
    for (const id of ids) if (id) n.set(id, (n.get(id) ?? 0) + 1);
    return n;
  };
  const places = tally(((links ?? []) as { user_id: string }[]).map((l) => l.user_id));
  const coming = tally(((nights ?? []) as { created_by: string | null }[]).map((e) => e.created_by));

  const rows: PlannerRow[] = await Promise.all(
    ((planners ?? []) as { user_id: string; username: string; display_name: string; contact_phone: string | null; is_active: boolean }[]).map(async (p) => {
      // A sign-in lasts for weeks, so the last thing they did in the portal is often the later of the two.
      const [auth, last] = await Promise.all([db.auth.admin.getUserById(p.user_id), db.from("planner_activity").select("at").eq("user_id", p.user_id).order("at", { ascending: false }).limit(1)]);
      const seen = [auth.data.user?.last_sign_in_at, ((last.data ?? []) as { at: string }[])[0]?.at].filter(Boolean).map((t) => new Date(t!).toISOString());
      return { ...p, places: places.get(p.user_id) ?? 0, nights: coming.get(p.user_id) ?? 0, seen: seen.sort().at(-1) ?? null };
    })
  );
  return <PlannerLogins rows={rows} />;
}
