import { adminDataClient } from "@/lib/adminAuth";
import { GroupReportsQueue, type QueueReport } from "@/components/admin/GroupReportsQueue";

export const dynamic = "force-dynamic";

/*
 * Reported group messages (0123). Apple (guideline 1.2) asks that reports on
 * what people post are acted on within a day, by taking it down and putting
 * out whoever posted it: both are buttons here. Two reports have already
 * hidden a message by the time it is read.
 *
 * Only what was reported is shown, never the conversation around it.
 */
export default async function AdminGroupReportsPage() {
  const db = await adminDataClient();
  const { data: open, error } = await db.from("room_reports").select("message_id, reason, created_at").eq("resolved", false).order("created_at").limit(300);
  if (error) {
    return (
      <div>
        <h1 className="font-display text-[24px] font-bold">Group reports</h1>
        <p className="mt-2 text-mutedbrown">This needs migration 0123.</p>
      </div>
    );
  }
  const reports = (open ?? []) as { message_id: number; reason: string | null; created_at: string }[];
  const ids = [...new Set(reports.map((r) => r.message_id))].slice(0, 100);
  const { data: messages } = ids.length
    ? await db.from("room_messages").select("id, user_id, kind, body, held_body, meta, status, created_at, rooms(name)").in("id", ids)
    : { data: [] };
  type Row = {
    id: number;
    user_id: string | null;
    kind: string;
    body: string;
    held_body: string | null;
    meta: { question?: string; options?: string[]; plan?: { title?: string } };
    status: string;
    created_at: string;
    rooms: { name: string | null } | null;
  };
  const rows = (messages ?? []) as unknown as Row[];
  const users = [...new Set(rows.flatMap((r) => r.user_id ?? []))];
  const { data: people } = users.length ? await db.from("profiles").select("id, email, display_name").in("id", users) : { data: [] };
  const who = new Map(((people ?? []) as { id: string; email: string | null; display_name: string | null }[]).map((p) => [p.id, [p.display_name, p.email].filter(Boolean).join(", ") || "No name"]));

  const items: QueueReport[] = rows
    .map((r) => {
      const about = reports.filter((x) => x.message_id === r.id);
      const poll = [r.meta.question, ...(r.meta.options ?? [])].filter(Boolean).join(" · ");
      return {
        id: r.id,
        group: r.rooms?.name ?? "A group",
        author: r.user_id ? (who.get(r.user_id) ?? "Unknown") : "Duro",
        byDuro: !r.user_id,
        words: r.held_body || r.body || poll || r.meta.plan?.title || "(nothing left to read)",
        status: r.status,
        reports: about.length,
        reasons: about.flatMap((x) => x.reason ?? []),
        since: about[0]?.created_at ?? r.created_at,
      };
    })
    .sort((a, b) => a.since.localeCompare(b.since));

  return (
    <div className="max-w-[860px]">
      <h1 className="font-display text-[24px] font-bold">Group reports</h1>
      <p className="mt-1 text-[14px] text-mutedbrown">
        Messages people reported in group chats, oldest first. Apple expects each one answered within a day. Only the reported message is
        shown here, not the conversation around it.
      </p>
      <GroupReportsQueue items={items} />
    </div>
  );
}
