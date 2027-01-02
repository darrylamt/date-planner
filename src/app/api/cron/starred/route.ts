import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { RUNS } from "@/lib/starTimes";
import { runStarReminders } from "@/lib/starredReminders";

/**
 * Reminders of what somebody starred (owner, 2 Jan 2027: "allow starring
 * events to get reminders"): the evening before, and a few hours before it
 * starts. What is sent, and to whom, is src/lib/starredReminders.ts.
 *
 * vercel.json runs this every hour from eight in the morning to nine at
 * night, because "a few hours before" is a different hour for everything on.
 * That needs Vercel's Pro plan: a Hobby account allows a job one run a day,
 * and refuses the whole deployment when it is asked for more (reminders/route.ts).
 *
 * With the cron secret, ?dry=1 says who would get what, without claiming or
 * sending anything.
 */
export const dynamic = "force-dynamic";
// Next keeps what a GET-only job reads and answers the next run with it (reminders/route.ts).
export const fetchCache = "force-no-store";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }
  const now = new Date();
  const hour = now.getUTCHours();
  if (hour < RUNS.from || hour > RUNS.to) return NextResponse.json({ skipped: "outside its hours", hour });

  const dry = new URL(req.url).searchParams.get("dry") === "1";
  try {
    const run = await runStarReminders(createServiceClient(), now, { dry });
    if (run.failures.length) console.warn(`starred reminders: ${run.failures.length} failed`, run.failures.slice(0, 5));
    return NextResponse.json({
      dry,
      hour,
      ...(run.waiting ? { waiting: "0124_event_stars.sql has not been run" } : {}),
      starred: run.starred,
      reminded: run.reminders.length,
      sent: run.sent,
      failed: run.failures.length,
      // What went out, for the run log: the words, never who they went to.
      copy: run.reminders.map(({ turn, title, body }) => ({ turn, title, body })),
    });
  } catch (e) {
    console.error("starred reminders could not be sent", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
