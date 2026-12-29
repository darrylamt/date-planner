import type { SupabaseClient } from "@supabase/supabase-js";
import { isPro } from "@/lib/entitlements";

/*
 * A free week of Pro (0119, owner 6 Dec 2026), given by Duro! itself:
 *   'trial'  offered after a first plan;
 *   'share'  when a friend answers "Are you in?" on a plan the account shared.
 * Each once per account. Never touches somebody who has Pro another way
 * (paid, or granted by hand). A week on top of a running free week extends
 * it. The week is an ordinary entitlements row with an end date, which every
 * Pro check already reads (entitlements.ts isPro, the database's is_pro).
 */
export type ProWeekSource = "trial" | "share";
export type ProWeekResult = { granted: true; until: string } | { granted: false; reason: "already-had" | "already-pro" | "error" };

const WEEK_MS = 7 * 864e5;

export async function grantProWeek(db: SupabaseClient, userId: string, source: ProWeekSource): Promise<ProWeekResult> {
  const { data: had } = await db.from("pro_weeks").select("user_id").eq("user_id", userId).eq("source", source).maybeSingle();
  if (had) return { granted: false, reason: "already-had" };

  const { data: row, error: unread } = await db.from("entitlements").select("tier, status, expires_at, source").eq("user_id", userId).maybeSingle();
  // Not the same as holding nothing: a week would be written over Pro that somebody pays for.
  if (unread) return { granted: false, reason: "error" };
  const current = row as { tier: string | null; status: string | null; expires_at: string | null; source: string | null } | null;
  const freeWeek = current?.source === "trial" || current?.source === "share";
  if (current && isPro(current) && !freeWeek) return { granted: false, reason: "already-pro" };

  // A running free week is extended; otherwise the week starts now.
  const from = current && isPro(current) && current.expires_at ? Math.max(Date.now(), Date.parse(current.expires_at)) : Date.now();
  const until = new Date(from + WEEK_MS).toISOString();

  const { error: e1 } = await db.from("pro_weeks").insert({ user_id: userId, source, expires_at: until });
  if (e1) return { granted: false, reason: e1.code === "23505" ? "already-had" : "error" };
  const { error: e2 } = await db
    .from("entitlements")
    .upsert({ user_id: userId, tier: "pro", status: "active", expires_at: until, source }, { onConflict: "user_id" });
  if (e2) return { granted: false, reason: "error" };
  return { granted: true, until };
}

/** Whether this account can still start the free trial. */
export async function trialAvailable(db: SupabaseClient, userId: string): Promise<boolean> {
  const [{ data: had }, { data: row }] = await Promise.all([
    db.from("pro_weeks").select("user_id").eq("user_id", userId).eq("source", "trial").maybeSingle(),
    db.from("entitlements").select("tier, status, expires_at").eq("user_id", userId).maybeSingle(),
  ]);
  if (had) return false;
  const current = row as { tier: string | null; status: string | null; expires_at: string | null } | null;
  return !(current && isPro(current));
}
