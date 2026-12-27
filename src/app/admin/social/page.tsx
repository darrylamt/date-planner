import type { SupabaseClient } from "@supabase/supabase-js";
import { adminDataClient } from "@/lib/adminAuth";
import { MONTH, addDays } from "@/lib/lineupText";
import { lineup, weekendCard, weekendCover } from "@/lib/socialPosts";
import { weekendCaptions, weekendPicks } from "@/lib/weekendPost";
import { SocialPosts, type SocialData, type SocialView } from "@/components/admin/SocialPosts";
import { todayIso } from "@/components/admin/dates";

export const dynamic = "force-dynamic";

/** What to post, ready made: pictures and words from what Duro! holds, so names, dates and prices are right. */
export default async function SocialPage({ searchParams }: { searchParams: { show?: string } }) {
  const db = await adminDataClient(["social"]);
  const view = (["weekend", "next4", "month", "blog"] as SocialView[]).find((v) => v === searchParams.show) ?? "weekend";
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return <SocialPosts data={await read(db, view, next)} month={MONTH[next.getUTCMonth()]} />;
}

/** Only the view that is open: each is reads of its own. */
async function read(db: SupabaseClient, view: SocialView, next: Date): Promise<SocialData> {
  if (view === "blog") {
    const { data } = await db.from("blog_posts").select("slug, title, published_at").eq("status", "published").order("published_at", { ascending: false }).limit(14);
    return { view, posts: ((data ?? []) as { slug: string; title: string; published_at: string }[]).map((p) => ({ slug: p.slug, title: p.title, day: p.published_at.slice(0, 10) })) };
  }
  if (view !== "weekend") {
    const today = todayIso();
    const first = next.toISOString().slice(0, 10);
    const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const [from, to] = view === "month" ? [first, last] : [today, addDays(today, 27)];
    return { view, title: view === "month" ? MONTH[next.getUTCMonth()] : "Coming up", from, to, best: (await lineup(db, from, to)).best };
  }
  const { days, picks } = await weekendPicks(db);
  return {
    view,
    from: days[0],
    // The colour and the size are put on in the browser. The cover first, then one each.
    cards: [{ title: "Cover", spec: weekendCover(days, picks) }, ...picks.map((p, i) => ({ title: p.title, spec: weekendCard(picks, i + 1) }))],
    ...weekendCaptions(days, picks),
  };
}
