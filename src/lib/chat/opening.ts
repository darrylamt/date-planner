import { unstable_cache } from "next/cache";
import { areaCentroids } from "../areaCentroids";
import { liveAreas } from "../coverage";
import { createServiceClient } from "../supabase/server";
import { buildOpeningContext } from "./system";
import { todayInAccra } from "./tools";

/*
 * The line every question to Durobot travels with, asked alone (/api/chat)
 * or in a group (roomDuro.ts): the date, the time, the season, the areas.
 *
 * It rides on the user turn rather than in the system prompt. In the prompt
 * it would change the cached prefix at midnight, for everybody at once; here
 * it costs a few tokens and invalidates nothing.
 */

/** The app's own area list (see /api/areas), held for five minutes rather than rebuilt per message. */
const areasForChat = unstable_cache(() => liveAreas(createServiceClient()), ["chat-live-areas"], { revalidate: 300 });

/** The middle of each area, for naming the nearest to a shared location: an hour, since areas move only when venues do. */
export const centresForChat = unstable_cache(() => areaCentroids(createServiceClient()), ["chat-area-centres"], { revalidate: 3600 });

/** Halloween season, 10 October to 5 November, on Accra's clock (UTC all year). */
function halloweenNow(at: Date): boolean {
  const m = at.getUTCMonth() + 1;
  const d = at.getUTCDate();
  return (m === 10 && d >= 10) || (m === 11 && d <= 5);
}

/** The festive season, 1 December to 2 January, on Accra's clock. */
function christmasNow(at: Date): boolean {
  const m = at.getUTCMonth() + 1;
  const d = at.getUTCDate();
  return m === 12 || (m === 1 && d <= 2);
}

/** The context line, and the areas it names. `season`: the app is dressed for one, by its dates or a preview from Profile. */
export async function openingFor(season?: "halloween" | "christmas"): Promise<{ line: string; areas: Awaited<ReturnType<typeof liveAreas>> }> {
  const now = new Date();
  /*
   * Grouped by city, so the assistant can tell Kumasi from a neighbourhood of
   * Accra. Only areas with something a plan can use, as the app lists them:
   * telling the model Duro "covers" two hundred neighbourhoods with nothing in
   * them invites searches that come back empty.
   */
  const areas = await areasForChat().catch(() => []);
  const byCity = new Map<string, string[]>();
  for (const a of areas) {
    const c = a.city || "Accra";
    byCity.set(c, [...(byCity.get(c) ?? []), a.name]);
  }
  const names = [...byCity].map(([c, list]) => (byCity.size > 1 ? `${c}: ${list.join(", ")}` : list.join(", ")));
  return {
    areas,
    line: buildOpeningContext(todayInAccra(), names, {
      halloween: season === "halloween" || halloweenNow(now),
      christmas: season === "christmas" || christmasNow(now),
      // Accra keeps GMT all year, so the UTC clock is the local one.
      time: now.toISOString().slice(11, 16),
    }),
  };
}
