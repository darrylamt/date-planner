import { adminDataClient } from "@/lib/adminAuth";
import { STAFF_ROLES, type StaffRole } from "@/lib/staff";
import { TeamManager, type StaffMember } from "@/components/admin/TeamManager";
import { NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

/**
 * Team: staff logins with one job each (0095).
 *
 * Each person's changes are counted by the database. They used to be read
 * and counted here, which stopped at the first thousand: one afternoon of
 * importing menus is more than that.
 */
export default async function TeamPage() {
  const db = await adminDataClient();
  const { data, error } = await db.from("staff_roles").select("user_id, role, username, created_at").order("username");
  if (error) return <NeedsMigration file="0095_staff_roles.sql" />;

  const people = new Map<string, { username: string; roles: string[]; since: string }>();
  for (const r of (data ?? []) as { user_id: string; role: string; username: string | null; created_at: string }[]) {
    const p = people.get(r.user_id) ?? { username: r.username ?? "?", roles: [], since: r.created_at };
    p.roles.push(r.role);
    if (r.created_at < p.since) p.since = r.created_at;
    people.set(r.user_id, p);
  }

  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const members: StaffMember[] = await Promise.all(
    [...people].map(async ([userId, p]) => {
      const [made, latest] = await Promise.all([
        db.from("staff_edits").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", week),
        db.from("staff_edits").select("created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1),
      ]);
      return {
        userId,
        username: p.username,
        roles: STAFF_ROLES.filter((r): r is StaffRole => p.roles.includes(r)),
        since: p.since,
        week: made.count ?? 0,
        last: ((latest.data ?? []) as { created_at: string }[])[0]?.created_at ?? null,
      };
    })
  );
  return <TeamManager members={members} />;
}
