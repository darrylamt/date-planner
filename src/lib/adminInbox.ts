import type { SupabaseClient } from "@supabase/supabase-js";
import type { GroupReport } from "@/components/admin/GroupReportsQueue";
import type { IssueRow } from "@/components/admin/IssuesReview";
import type { ReportRow } from "@/components/admin/ReportsReview";
import type { QueueReview } from "@/components/admin/ReviewsQueue";

/*
 * What somebody is waiting on, for Admin -> Inbox (27 Dec 2026). Four pages
 * used to read these one each; the Inbox reads them side by side. A table
 * that is not there yet reads as nothing waiting.
 *
 * Service role: call these only behind the admin gate.
 */

/** People by id, as the admin knows them: name, then email. */
async function peopleById(db: SupabaseClient, ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!wanted.length) return new Map();
  const { data } = await db.from("profiles").select("id, email, display_name").in("id", wanted);
  return new Map(((data ?? []) as { id: string; email: string | null; display_name: string | null }[]).map((p) => [p.id, [p.display_name, p.email].filter(Boolean).join(", ") || "No name"]));
}

/** What people found wrong with a place once they got there. A wrong number is here too: that somebody tried it and it failed. */
export async function openReports(db: SupabaseClient): Promise<ReportRow[]> {
  const { data } = await db
    .from("venue_reports")
    .select("id, venue_id, report_type, note, suggested_price_ghs, rating, created_at, venues(name, is_active, avg_cost_per_person_ghs, pricing_mode, aesthetics, areas(name))")
    .eq("status", "open")
    .order("created_at", { ascending: false });
  type Row = Omit<ReportRow, "venue_name" | "area" | "current_price" | "current_aesthetics" | "pricing_mode" | "is_active"> & {
    venues: { name: string; is_active: boolean; avg_cost_per_person_ghs: number | null; pricing_mode: string | null; aesthetics: number | null; areas: { name: string } | null } | null;
  };
  return ((data ?? []) as unknown as Row[]).map(({ venues: v, ...r }) => ({
    ...r,
    venue_name: v?.name ?? "Unknown venue",
    area: v?.areas?.name ?? "",
    current_aesthetics: v?.aesthetics ?? null,
    current_price: v?.avg_cost_per_person_ghs ?? null,
    pricing_mode: v?.pricing_mode ?? "per_person",
    is_active: v?.is_active ?? true,
  }));
}

/**
 * What people say is broken about Duro itself (0052), oldest first: somebody
 * is waiting to hear whether the thing they hit is being fixed, and newest
 * first is how the one open longest becomes the one nobody reaches.
 */
export async function openIssues(db: SupabaseClient): Promise<IssueRow[]> {
  const { data } = await db
    .from("issue_reports")
    .select("id, area, message, context, reporter_id, reporter_device, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: true });
  const rows = (data ?? []) as (Omit<IssueRow, "reporter"> & { reporter_id: string | null })[];
  const who = await peopleById(db, rows.map((r) => r.reporter_id));
  return rows.map(({ reporter_id, ...r }) => ({ ...r, reporter: reporter_id ? (who.get(reporter_id) ?? null) : null }));
}

type ReviewRow = { id: string; user_id: string; body: string; status: string; held_reason: string | null; reports: number; created_at: string; venues: { name: string } | null };
const REVIEW = "id, user_id, body, status, held_reason, reports, created_at, venues(name)";

async function asQueue(db: SupabaseClient, rows: ReviewRow[]): Promise<QueueReview[]> {
  const reported = rows.filter((r) => r.reports || r.status === "held").map((r) => r.id);
  const [who, { data: reports }] = await Promise.all([
    peopleById(db, rows.map((r) => r.user_id)),
    reported.length ? db.from("review_reports").select("review_id, reason").in("review_id", reported).eq("resolved", false) : Promise.resolve({ data: [] }),
  ]);
  const reasons = (id: string) => ((reports ?? []) as { review_id: string; reason: string | null }[]).flatMap((x) => (x.review_id === id && x.reason ? [x.reason] : []));
  return rows.map(({ venues, user_id, ...r }) => ({ ...r, venue: venues?.name ?? "A venue", author: who.get(user_id) ?? "Unknown", reasons: reasons(r.id) }));
}

/** Reviews (0120) the filter or three reports hid, and any reported at all. Null before 0120 has run. */
export async function waitingReviews(db: SupabaseClient): Promise<QueueReview[] | null> {
  const { data, error } = await db.from("venue_reviews").select(REVIEW).or("status.eq.held,reports.gt.0").neq("status", "removed").order("created_at", { ascending: false }).limit(100);
  return error ? null : asQueue(db, (data ?? []) as unknown as ReviewRow[]);
}

/** The newest reviews people can see. */
export async function latestReviews(db: SupabaseClient): Promise<QueueReview[]> {
  const { data } = await db.from("venue_reviews").select(REVIEW).eq("status", "visible").order("created_at", { ascending: false }).limit(40);
  return asQueue(db, (data ?? []) as unknown as ReviewRow[]);
}

/**
 * Reported group messages (0123), oldest first. Apple (guideline 1.2) asks
 * that a report is acted on within a day, by taking the message down and
 * putting out whoever posted it. Two reports have already hidden a message by
 * the time it is read. Only what was reported is shown, never the
 * conversation around it.
 */
export async function groupReports(db: SupabaseClient): Promise<GroupReport[]> {
  const { data: open } = await db.from("room_reports").select("message_id, reason, created_at").eq("resolved", false).order("created_at").limit(300);
  const reports = (open ?? []) as { message_id: number; reason: string | null; created_at: string }[];
  if (!reports.length) return [];
  const { data } = await db
    .from("room_messages")
    .select("id, user_id, kind, body, held_body, meta, status, created_at, rooms(name)")
    .in("id", [...new Set(reports.map((r) => r.message_id))].slice(0, 100));
  type Row = {
    id: number;
    user_id: string | null;
    body: string;
    held_body: string | null;
    meta: { question?: string; options?: string[]; plan?: { title?: string } };
    status: string;
    created_at: string;
    rooms: { name: string | null } | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  const who = await peopleById(db, rows.map((r) => r.user_id));
  return rows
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
}
