import { NextResponse } from "next/server";
import { z } from "zod";
import { createFreshServiceClient, getCaller } from "@/lib/supabase/server";
import { REPORTS_TO_HOLD, VOTE_MIN_ACCOUNT_DAYS, authorName, holdReason, plannedThere, returnScore } from "@/lib/reviews";
import { allow, rateKey } from "@/lib/rateLimit";

/*
 * Venue reviews and "Would you go back?" (0120; src/lib/reviews.ts).
 *
 * GET ?venueId=   the score, this account's vote, and the visible reviews
 *                 (most useful first), without anyone the account blocked
 * POST            one action: vote | review | react | report | block | delete
 *
 * Signed-in accounts only for writing; anybody may read.
 */
export const dynamic = "force-dynamic";

async function account(req: Request) {
  const c = await getCaller(req).catch(() => null);
  return c && !c.anonymous ? c.id : null;
}

export async function GET(req: Request) {
  const venueId = new URL(req.url).searchParams.get("venueId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(venueId)) return NextResponse.json({ error: "Which venue?" }, { status: 400 });
  const db = createFreshServiceClient();
  const me = await account(req);

  const [score, { data: rows }, mine, blocked] = await Promise.all([
    returnScore(db, venueId),
    db.from("venue_reviews").select("id, user_id, body, price_right, ups, downs, created_at, updated_at, plan_id").eq("venue_id", venueId).eq("status", "visible").limit(200),
    me ? db.from("venue_votes").select("would_return").eq("venue_id", venueId).eq("user_id", me).maybeSingle() : Promise.resolve({ data: null }),
    me ? db.from("user_blocks").select("blocked_id").eq("blocker_id", me) : Promise.resolve({ data: [] }),
  ]);
  const hidden = new Set(((blocked.data ?? []) as { blocked_id: string }[]).map((b) => b.blocked_id));
  const list = ((rows ?? []) as { id: string; user_id: string; body: string; price_right: string | null; ups: number; downs: number; created_at: string; updated_at: string; plan_id: string | null }[]).filter(
    (r) => !hidden.has(r.user_id),
  );

  const authors = [...new Set(list.map((r) => r.user_id))];
  const names = new Map<string, string>();
  for (let i = 0; i < authors.length; i += 150) {
    const { data } = await db.from("profiles").select("id, display_name").in("id", authors.slice(i, i + 150));
    for (const p of (data ?? []) as { id: string; display_name: string | null }[]) names.set(p.id, authorName(p.display_name));
  }
  const myReacts = new Map<string, number>();
  if (me && list.length) {
    const { data } = await db.from("review_votes").select("review_id, value").eq("user_id", me).in("review_id", list.map((r) => r.id));
    for (const v of (data ?? []) as { review_id: string; value: number }[]) myReacts.set(v.review_id, v.value);
  }

  // Most useful first: net votes, then newest.
  list.sort((a, b) => b.ups - b.downs - (a.ups - a.downs) || b.created_at.localeCompare(a.created_at));
  return NextResponse.json({
    score,
    myVote: (mine.data as { would_return: boolean } | null)?.would_return ?? null,
    reviews: list.map((r) => ({
      id: r.id,
      author: names.get(r.user_id) ?? "A Duro! user",
      body: r.body,
      priceRight: r.price_right,
      ups: r.ups,
      downs: r.downs,
      at: r.updated_at,
      visited: Boolean(r.plan_id),
      mine: r.user_id === me,
      myReact: myReacts.get(r.id) ?? 0,
    })),
  });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("vote"), venueId: z.string().uuid(), wouldReturn: z.boolean() }),
  z.object({
    action: z.literal("review"),
    venueId: z.string().uuid(),
    body: z.string().trim().min(3).max(1200),
    priceRight: z.enum(["yes", "higher", "lower"]).nullable().optional(),
    planSlug: z.string().max(40).optional(),
  }),
  z.object({ action: z.literal("react"), reviewId: z.string().uuid(), value: z.union([z.literal(1), z.literal(-1), z.literal(0)]) }),
  z.object({ action: z.literal("report"), reviewId: z.string().uuid(), reason: z.string().max(300).optional() }),
  z.object({ action: z.literal("block"), reviewId: z.string().uuid() }),
  z.object({ action: z.literal("delete"), reviewId: z.string().uuid() }),
]);

/** Up and down counts kept on the review, from the votes themselves. */
async function recount(db: ReturnType<typeof createFreshServiceClient>, reviewId: string) {
  const { data } = await db.from("review_votes").select("value").eq("review_id", reviewId);
  const v = (data ?? []) as { value: number }[];
  await db.from("venue_reviews").update({ ups: v.filter((x) => x.value === 1).length, downs: v.filter((x) => x.value === -1).length }).eq("id", reviewId);
}

export async function POST(req: Request) {
  const me = await account(req);
  if (!me) return NextResponse.json({ ok: false, message: "Sign in to do that." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: "Something in that isn't right." }, { status: 400 });
  if (!(await allow(rateKey("reviews", me), 3600, 60))) return NextResponse.json({ ok: false, message: "That's a lot in a short time. Try again later." }, { status: 429 });
  const db = createFreshServiceClient();
  const b = parsed.data;
  const now = new Date().toISOString();

  if (b.action === "vote") {
    const { data: u } = await db.auth.admin.getUserById(me);
    const ageDays = u?.user?.created_at ? (Date.now() - Date.parse(u.user.created_at)) / 864e5 : 0;
    if (ageDays < VOTE_MIN_ACCOUNT_DAYS) {
      return NextResponse.json({ ok: false, message: `Accounts can vote once they're a week old. Yours can from ${new Date(Date.parse(u!.user!.created_at) + VOTE_MIN_ACCOUNT_DAYS * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` }, { status: 403 });
    }
    const weight = (await plannedThere(db, me, b.venueId)) ? 2 : 1;
    const { error } = await db.from("venue_votes").upsert({ venue_id: b.venueId, user_id: me, would_return: b.wouldReturn, weight, updated_at: now }, { onConflict: "venue_id,user_id" });
    if (error) return NextResponse.json({ ok: false, message: "That didn't save. Try again." }, { status: 500 });
    return NextResponse.json({ ok: true, score: await returnScore(db, b.venueId) });
  }

  if (b.action === "review") {
    let planId: string | null = null;
    if (b.planSlug) {
      const { data: p } = await db.from("plans").select("id").eq("share_slug", b.planSlug).eq("user_id", me).maybeSingle();
      planId = (p as { id: string } | null)?.id ?? null;
    }
    const held = holdReason(b.body);
    const { error } = await db.from("venue_reviews").upsert(
      {
        venue_id: b.venueId,
        user_id: me,
        body: b.body,
        price_right: b.priceRight ?? null,
        ...(planId ? { plan_id: planId } : {}),
        status: held ? "held" : "visible",
        held_reason: held ? `It has ${held}.` : null,
        updated_at: now,
      },
      { onConflict: "venue_id,user_id" },
    );
    if (error) return NextResponse.json({ ok: false, message: "That didn't save. Try again." }, { status: 500 });
    return NextResponse.json({
      ok: true,
      held: Boolean(held),
      message: held ? `Thanks. It has ${held} in it, so the team will check it before it shows.` : "Thanks, it's up.",
    });
  }

  const { data: review } = await db.from("venue_reviews").select("id, user_id, reports, status").eq("id", b.reviewId).maybeSingle();
  const r = review as { id: string; user_id: string; reports: number; status: string } | null;
  if (!r) return NextResponse.json({ ok: false, message: "That review is gone." }, { status: 404 });

  if (b.action === "react") {
    if (r.user_id === me) return NextResponse.json({ ok: false, message: "That's your own review." }, { status: 400 });
    if (b.value === 0) await db.from("review_votes").delete().eq("review_id", r.id).eq("user_id", me);
    else await db.from("review_votes").upsert({ review_id: r.id, user_id: me, value: b.value }, { onConflict: "review_id,user_id" });
    await recount(db, r.id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "report") {
    const { error } = await db.from("review_reports").insert({ review_id: r.id, reporter_id: me, reason: b.reason ?? null });
    if (!error) {
      const reports = r.reports + 1;
      await db
        .from("venue_reviews")
        .update({ reports, ...(reports >= REPORTS_TO_HOLD && r.status === "visible" ? { status: "held", held_reason: `${reports} reports.` } : {}) })
        .eq("id", r.id);
    }
    return NextResponse.json({ ok: true, message: "Thanks. The team will look at it." });
  }

  if (b.action === "block") {
    if (r.user_id === me) return NextResponse.json({ ok: false, message: "That's your own review." }, { status: 400 });
    await db.from("user_blocks").upsert({ blocker_id: me, blocked_id: r.user_id }, { onConflict: "blocker_id,blocked_id" });
    return NextResponse.json({ ok: true, message: "You won't see their reviews again." });
  }

  // delete: your own review only.
  if (r.user_id !== me) return NextResponse.json({ ok: false, message: "Only the author can delete it." }, { status: 403 });
  await db.from("venue_reviews").delete().eq("id", r.id);
  return NextResponse.json({ ok: true });
}
