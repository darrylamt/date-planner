import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Events already on Duro at a venue on a day (owner, 8 Dec 2026: catch
 * duplicates). Gaderin, Aya, passa and Instagram often list the same night,
 * so before one is added the events already there that day are shown and the
 * person adding it decides. Not a block: two different nights at one venue
 * on one day are real.
 */
export async function sameDayEvents(
  db: SupabaseClient,
  venueId: string,
  date: string,
  except: { id?: string; externalKey?: string } = {},
): Promise<{ id: string; title: string; start_time: string | null }[]> {
  const { data } = await db.from("events").select("id, title, start_time, external_key").eq("venue_id", venueId).eq("event_date", date).eq("is_active", true);
  return ((data ?? []) as { id: string; title: string; start_time: string | null; external_key: string | null }[])
    .filter((e) => e.id !== except.id && (!except.externalKey || e.external_key !== except.externalKey))
    .map(({ id, title, start_time }) => ({ id, title, start_time }));
}
