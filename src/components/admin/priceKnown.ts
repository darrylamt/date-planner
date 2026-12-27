import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Takes "we don't know what it costs" off places that have just been given a
 * menu or a price, and off the branches that use the same menu.
 *
 * The mark keeps a place out of plans whatever else it holds, its menu
 * included, and nothing took it off: on 27 Dec 2026 six places had whole
 * menus on file (Noble House Spintex 392 dishes) and no plan could use them.
 * Only ever changes "unknown": an estimate somebody chose stays an estimate.
 */
export async function priceKnown(db: SupabaseClient, venueIds: string[]): Promise<string | null> {
  const ids = [...new Set(venueIds)];
  for (let i = 0; i < ids.length; i += 60) {
    const some = ids.slice(i, i + 60).join(",");
    const { error } = await db.from("venues").update({ price_source: "menu" }).eq("price_source", "unknown").or(`id.in.(${some}),menu_shared_from.in.(${some})`);
    if (error) return error.message;
  }
  return null;
}
