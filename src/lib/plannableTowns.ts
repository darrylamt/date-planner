import type { SupabaseClient } from "@supabase/supabase-js";
import { fillsAt } from "./budgetSearch";
import { DEFAULT_CITY, defaultInputs } from "./planConstants";
import { planInputsSchema } from "./schemas";
import type { PlanInputs } from "./types";

/**
 * The towns a day plan can actually be made in, found by asking the planner
 * (owner, 19 Dec 2026: "keep towns that can't build a plan hidden").
 *
 * liveAreas lists an area once one venue there has a price, but a plan needs
 * two that fit together. In December thirteen of fifteen towns could not make
 * one at any time of day, even at GHS 2,000 for two: Cape Coast prices one
 * place, Takoradi none of its sixteen places to eat or drink. Somebody who
 * picked one raised their budget nine times, to GHS 10,000, for an answer
 * that was never going to change.
 *
 * So each town is asked for a real plan, the planner's own way: a date for
 * two on the coming Saturday at GHS 2,000, early afternoon, evening or late
 * morning. Any one that works keeps the town. Accra is not asked.
 */
const TIMES = ["13:00", "18:00", "11:00"];
const BUDGET = 2000;

/** The coming Saturday in Accra (GMT all year), never today, whose earlier hours may be over. */
function comingSaturday(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

async function townPlans(supabase: SupabaseClient, city: string, date: string, startedAt: number): Promise<boolean> {
  for (const startTime of TIMES) {
    const inputs = planInputsSchema.parse({
      ...defaultInputs(),
      city,
      surpriseMe: true,
      date,
      startTime,
      occasion: "date_night",
      partySize: 2,
      budget: BUDGET,
    }) as PlanInputs;
    const ok = await fillsAt(supabase, inputs, startedAt);
    // A failed read keeps the town: hiding one over an error is worse than offering it.
    if (ok !== false) return true;
  }
  return false;
}

/**
 * Of these towns, the ones a plan can be made in. The first is asked alone,
 * so the tables every plan reads are in memory (catalogCache.ts) before the
 * rest are asked together: thirteen at once would each read them afresh.
 */
export async function townsThatPlan(supabase: SupabaseClient, towns: string[]): Promise<string[]> {
  const date = comingSaturday();
  const startedAt = Date.now();
  const asked = towns.filter((t) => t !== DEFAULT_CITY);
  const keep = new Set<string>(towns.filter((t) => t === DEFAULT_CITY));
  if (asked.length) {
    const [first, ...rest] = asked;
    if (await townPlans(supabase, first, date, startedAt)) keep.add(first);
    const results = await Promise.all(rest.map((t) => townPlans(supabase, t, date, startedAt)));
    rest.forEach((t, i) => results[i] && keep.add(t));
  }
  return towns.filter((t) => keep.has(t));
}
