import { createCatalogClient } from "@/lib/supabase/server";
import { weekendPicks } from "@/lib/weekendPost";
import { weekendCardSpec, weekendSpec } from "@/lib/socialPosts";
import { FLYER_FORMATS, FLYER_THEMES, renderFlyer } from "@/lib/flyer";

/*
 * The weekend post's pictures: ?i=0 is the cover, a line per pick in the
 * shape of a lineup poster (owner, 15 Nov 2026); ?i=1..5 one pick each with
 * its photo. &theme= and &format= as the Flyer maker's. Built from the same
 * picks as Admin → Social, so the words and pictures agree. An event's card
 * carries its date as a sticker ("Saturday 19 Dec, 8pm"). Catalogue data
 * only, so it stays public like the rest of the catalogue.
 */
export const runtime = "nodejs";
export const revalidate = 3600;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const i = Math.max(0, Math.min(5, Number(url.searchParams.get("i") ?? 0) || 0));
  const theme = FLYER_THEMES.find((t) => t === url.searchParams.get("theme")) ?? "rose";
  const format = FLYER_FORMATS.find((f) => f === url.searchParams.get("format")) ?? "post";
  const { days, picks } = await weekendPicks(createCatalogClient());

  if (i === 0 || !picks[i - 1]) return renderFlyer(weekendSpec(days, picks, theme, format), url.origin);
  return renderFlyer(weekendCardSpec(picks, i, theme, format), url.origin);
}
