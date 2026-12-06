import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Venue reviews and "Would you go back?" (0120, owner 6 Dec 2026).
 *
 * The rules, kept here so every route applies the same ones:
 * - Voting needs an account at least a week old; a vote from somebody who had
 *   the venue in a saved plan counts double in the score.
 * - Words are filtered before anyone sees them: phone numbers, links and
 *   abuse hold a review for the team instead of publishing it (Apple's rule
 *   for anything people post, and no "call 024…" spam on a venue page).
 * - Three reports hold a review until the team looks.
 * - Authors are shown by first name and initial, never their email.
 */

export const VOTE_MIN_ACCOUNT_DAYS = 7;
export const REPORTS_TO_HOLD = 3;

/** Why a review should wait for the team, or null when it can go up. */
export function holdReason(body: string): string | null {
  const t = body.toLowerCase();
  if (/(?:\+?233|\b0)[\s-]?[2-5]\d(?:[\s-]?\d){7}\b/.test(body)) return "a phone number";
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|gh|net|org|io|co)\b/i.test(body)) return "a link";
  if (/@[a-z0-9_.]{3,}/i.test(body)) return "a social handle";
  /*
   * Abuse: whole words only, so "shito" (the pepper sauce) and "twee" pass.
   * English, and the Twi and Ga insults that would never belong in a review.
   */
  const abuse = [
    "f+u+c+k+(?:ing|er|ers|ed|s)?", "sh[i1]t(?:ty|s)?", "b[i1]tch(?:es)?", "c+u+n+t+s?", "n[i1]gg(?:a|er)s?",
    "wh[o0]res?", "sluts?", "retard(?:ed|s)?", "bastards?", "kwasia(?:s)?", "aboa", "gyimii", "ashawo", "kotia", "tw[e3]", "ewu",
  ];
  if (new RegExp(`\\b(?:${abuse.join("|")})\\b`, "i").test(t)) return "language";
  return null;
}

/** "Ama K." from a display name; a neutral name when there is none. */
export function authorName(displayName: string | null | undefined): string {
  const parts = (displayName ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "A Duro! user";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

/** Whether this account had the venue in a plan it saved: its vote counts double. */
export async function plannedThere(db: SupabaseClient, userId: string, venueId: string): Promise<boolean> {
  // A person has a handful of saved plans: read them and look for the venue among the stops.
  const { data } = await db.from("plans").select("itinerary").eq("user_id", userId).limit(200);
  return ((data ?? []) as { itinerary: unknown }[]).some((p) => JSON.stringify(p.itinerary ?? "").includes(venueId));
}

/** "87% would go back (46 votes)", weighted; null below three votes, where a percentage says nothing. */
export async function returnScore(db: SupabaseClient, venueId: string): Promise<{ percent: number; votes: number } | null> {
  const { data } = await db.from("venue_votes").select("would_return, weight").eq("venue_id", venueId);
  const rows = (data ?? []) as { would_return: boolean; weight: number }[];
  if (rows.length < 3) return rows.length ? { percent: -1, votes: rows.length } : null;
  const total = rows.reduce((s, r) => s + r.weight, 0);
  const yes = rows.reduce((s, r) => s + (r.would_return ? r.weight : 0), 0);
  return { percent: Math.round((yes / total) * 100), votes: rows.length };
}
