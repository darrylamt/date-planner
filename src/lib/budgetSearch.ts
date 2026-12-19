import type { SupabaseClient } from "@supabase/supabase-js";
import { BUDGET_MAX } from "./budget";
import { fetchCandidates } from "./matching";
import { planItinerary } from "./planner";
import type { Taste } from "./taste";
import type { PlanInputs } from "./types";

/**
 * What would actually fill a plan that failed, found by trying rather than
 * guessed (owner, 19 Dec 2026).
 *
 * The budget button used to offer half as much again, whether or not that
 * could work. A first date at GHS 200 for two was offered 300 and needed 600.
 * Somebody in Cape Coast pressed it nine times, to GHS 10,000, in a town
 * where we price one place, and the answer never changed. So the planner
 * now tries before it offers.
 */

/** Budgets the search may offer: round figures, up to the most the questionnaire takes. */
const STEPS = [100, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, BUDGET_MAX];

/** How far into a request another try may start. The plan route has sixty seconds. */
const SEARCH_UNTIL_MS = 40_000;

/**
 * Whether the planner can make this plan, exactly as asked: true or false,
 * or undefined when there was no time left to look or the read failed.
 */
export async function fillsAt(supabase: SupabaseClient, inputs: PlanInputs, startedAt: number, taste: Taste | null = null): Promise<boolean | undefined> {
  if (Date.now() - startedAt > SEARCH_UNTIL_MS) return undefined;
  try {
    const candidates = await fetchCandidates(supabase, inputs, { taste });
    return candidates.venues.length >= 2 && planItinerary(inputs, candidates) != null;
  } catch {
    return undefined;
  }
}

/**
 * The least budget above `above` at which this plan can be made: null when
 * none can, undefined when there was no time to find out.
 *
 * The dearest is tried first, because when that fails no budget will, and
 * one try says so. Then the steps are halved towards the cheapest that
 * still works: four or five tries rather than twenty.
 */
export async function budgetThatWorks(
  supabase: SupabaseClient,
  inputs: PlanInputs,
  above: number,
  startedAt: number,
  taste: Taste | null = null
): Promise<number | null | undefined> {
  const steps = STEPS.filter((b) => b > above);
  if (!steps.length) return null;
  const at = (i: number) => fillsAt(supabase, { ...inputs, budget: steps[i] }, startedAt, taste);
  const top = await at(steps.length - 1);
  if (top !== true) return top === false ? null : undefined;
  let lo = -1;
  let hi = steps.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const ok = await at(mid);
    // Out of time: the dearer figure already known to work is still a true answer.
    if (ok === undefined) break;
    if (ok) hi = mid;
    else lo = mid;
  }
  return steps[hi];
}
