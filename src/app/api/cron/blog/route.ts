import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { writeDailyPost, type BlogKind } from "@/lib/blog";
import { freshUrls, pingIndexNow } from "@/lib/indexnow";
import { POSTS } from "@/lib/listCache";

/**
 * The daily blog post (src/lib/blog.ts), 06:00 every day from vercel.json.
 * With the cron secret, ?dry=1 writes nothing and returns the draft;
 * &kind= picks the topic whatever the day.
 */
export const dynamic = "force-dynamic";
/*
 * Next keeps what a GET-only job reads and answers the next run with it, for
 * good. Found 27 Dec 2026: the blog could not see what it had
 * written, so it wrote about Osu for a month and then East Legon.
 */
export const fetchCache = "force-no-store";
export const maxDuration = 60;

const KINDS: BlogKind[] = ["cheap-eats", "date-night", "spotlight", "weekend", "coming-up", "cafes"];

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }
  const url = new URL(req.url);
  const kind = KINDS.find((k) => k === url.searchParams.get("kind"));
  const db = createServiceClient();
  const dry = url.searchParams.get("dry") === "1";
  const result = await writeDailyPost(db, new Date(), { dry, ...(kind ? { kind } : {}) });
  // On the blog's front page at once, and at the foot of the other posts.
  if (result.ok && !dry) revalidateTag(POSTS);
  // Then tell Bing and the other IndexNow engines what is new since yesterday's run (lib/indexnow.ts).
  const indexnow = dry ? null : await pingIndexNow(await freshUrls(db, new Date(Date.now() - 25 * 3600 * 1000)).catch(() => [])).catch(() => null);
  return NextResponse.json(result.ok ? { ok: true, slug: result.post.slug, title: result.post.title, indexnow } : { ...result, indexnow });
}
