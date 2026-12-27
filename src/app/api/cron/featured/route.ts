import { NextResponse } from "next/server";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { refillFeatured } from "@/lib/featuredRefill";

/**
 * Just after midnight: the Featured shelf's ten for the week, on a Monday
 * (owner, 27 Dec 2026; featuredRefill.ts). On other nights it finds them there
 * and does nothing. `?dry=1` says who it would add and adds nobody.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  // No secret configured means nobody may call it, not everybody.
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }
  try {
    const dry = new URL(req.url).searchParams.get("dry") === "1";
    return NextResponse.json({ ok: true, ...(await refillFeatured(createFreshServiceClient(), { dry })) });
  } catch (e) {
    console.error("the Featured shelf could not be refilled", e);
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
