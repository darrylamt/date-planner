import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who a branch may borrow a menu from.
 *
 * Only venues that own their menu: migration 0024 keeps sharing exactly one
 * level deep with a trigger, so pointing at a venue that is itself borrowing
 * would be rejected on save. Filtering here means the choice is never offered
 * rather than offered and refused.
 */
export async function menuOwners(db: SupabaseClient, not?: string): Promise<{ id: string; name: string; area: string }[]> {
  const { data } = await db.from("venues").select("id, name, areas(name)").eq("is_active", true).is("menu_shared_from", null).order("name");
  return ((data ?? []) as unknown as { id: string; name: string; areas: { name: string } | null }[])
    .filter((o) => o.id !== not)
    .map((o) => ({ id: o.id, name: o.name, area: o.areas?.name ?? "" }));
}
