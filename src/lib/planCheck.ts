import { SPOTLIGHT_EVENT_IDS } from "./spotlight";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Candidates } from "./matching";
import { planItinerary, type PlannedItinerary } from "./planner";
import { freeTierAllowed, geminiJSON } from "./gemini";
import type { PlanInputs } from "./types";

/**
 * A second pair of eyes on each plan before it is shown (Gemini, free tier).
 *
 * The planner is rules, and rules miss what a person sees at a glance: two
 * dessert stops in a row, a sports bar on an anniversary, a nightcap forty
 * minutes across town after dinner. The check reads the plan and names what
 * is wrong; a serious problem at a stop sends the planner round once more
 * without that venue, and the better plan is the one shown. It never writes
 * the plan itself, and never holds one up: no answer in time, the plan stands.
 *
 * ── what it is sent ───────────────────────────────────────────────────────
 * The outing's shape and the venues only: occasion, party size, budget,
 * vibes, times, the stops and what is ordered. Never a name, a partner's
 * details, notes or anything typed: free-tier requests may be used by Google,
 * and the consent screen promises the personal parts go to Anthropic alone.
 *
 * Every verdict is kept in plan_checks (0088), so whether this helps can be
 * read rather than assumed.
 */
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemma-4-31b-it"];
/** How far into a request the check may still start, leaving room for the plan's words. */
const SPARE_UNTIL_MS = 25_000;
/** The most a plan waits for its check, rebuild and second look included. */
const DEADLINE_MS = 9000;

type Problem = {
  stop: number;
  kind: "wrong_for_occasion" | "too_loud" | "repetitive" | "too_far" | "odd_order" | "wrong_time" | "other";
  severity: "minor" | "serious";
  note: string;
};

const SCHEMA = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", enum: ["good", "problem"] },
    problems: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          stop: { type: "INTEGER" },
          kind: { type: "STRING", enum: ["wrong_for_occasion", "too_loud", "repetitive", "too_far", "odd_order", "wrong_time", "other"] },
          severity: { type: "STRING", enum: ["minor", "serious"] },
          note: { type: "STRING" },
        },
        required: ["stop", "kind", "severity", "note"],
      },
    },
  },
  required: ["verdict", "problems"],
};

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** The plan as the check sees it: shape and places, nobody's details. */
export function describePlan(inputs: PlanInputs, plan: PlannedItinerary): string {
  const lines = plan.stops.map((s, i) => {
    const ride = plan.hops[i] && i < plan.stops.length - 1 ? ` Then ${plan.hops[i].mins} min to the next stop.` : "";
    const what = s.orders.slice(0, 5).map((o) => `${o.qty}x ${o.item}`).join(", ");
    return `Stop ${i + 1}: ${s.label} at ${s.venue.name} (${s.venue.type}, ${s.venue.areas?.name ?? "Accra"})${
      s.event ? `, for the event "${s.event.title}"` : ""
    }, ${clock(s.arrivalMinutes)} for ${s.durationMins} min, GHS ${Math.round(s.cost)}${what ? `: ${what}` : ""}.${
      s.venue.insights?.noise ? ` Noise: ${s.venue.insights.noise}.` : ""
    }${ride}`;
  });
  return [
    `Occasion: ${inputs.occasion.replace(/_/g, " ")}. Party of ${inputs.partySize}. Budget GHS ${inputs.budget}, plan total GHS ${Math.round(plan.total)}.`,
    `Wanted: ${inputs.vibes?.length ? inputs.vibes.join(", ") : "no particular vibe"}${inputs.focus && inputs.focus !== "everything" ? `, mostly ${inputs.focus}` : ""}. Starts ${inputs.startTime} on ${inputs.date}.`,
    ...lines,
  ].join("\n");
}

export async function checkPlan(
  candidates: Candidates,
  inputs: PlanInputs,
  plan: PlannedItinerary,
  log?: SupabaseClient | null,
  /**
   * When the request began. The check spends only what the request can
   * spare: on 20 Oct it ran inside requests that already took ten seconds
   * to gather candidates, and three plans hit Vercel's sixty. Past
   * SPARE_UNTIL_MS it is skipped; near it, it gets less time.
   */
  requestStart: number = Date.now()
): Promise<PlannedItinerary> {
  // PLAN_CHECK=off turns it off without a deploy of code.
  if (process.env.PLAN_CHECK === "off") return plan;
  // Nor for somebody planning from where Google's free tier may not be used: they get the planner's own plan (27 Dec 2026).
  if (!freeTierAllowed()) return plan;
  const started = Date.now();
  const spare = SPARE_UNTIL_MS - (started - requestStart);
  if (spare < 3000) {
    await log
      ?.from("plan_checks")
      .insert({ occasion: inputs.occasion, verdict: "skipped", problems: [], action: "kept", model: null, ms: 0 })
      .then(
        () => undefined,
        () => undefined
      );
    return plan;
  }
  const budget = Math.min(DEADLINE_MS, spare);
  const r = await judge(inputs, plan, budget);

  const record = (verdict: "good" | "flagged" | "skipped", problems: Problem[], action: "kept" | "replanned" | "replan_failed", model: string | null) =>
    log
      ?.from("plan_checks")
      .insert({ occasion: inputs.occasion, verdict, problems, action, model, ms: Date.now() - started })
      .then(
        () => undefined,
        () => undefined
      );

  if (!r) {
    await record("skipped", [], "kept", null);
    return plan;
  }
  const { problems, model } = r;
  /*
   * A stop worth changing: serious, and not something the person asked for.
   * Events are mostly the planner's own choice (a Gaderin night that fitted
   * the vibe), and one that is wrong for the occasion is the commonest thing
   * the check catches: a Saturday hype party in a first date. A film is
   * different when "Catch a movie" was asked for: it stays and the check's
   * point about it is only recorded. A film the planner added unasked
   * (movies.ts, filmByDefault) is its own choice like any other event.
   */
  const targets = [
    ...new Set(
      problems
        .filter((p) => {
          const ev = plan.stops[p.stop - 1].event;
          // The place they asked for the outing to be built around (PlanInputs.venueId) is theirs to change, not the check's.
          if (inputs.venueId && plan.stops[p.stop - 1].venue.id === inputs.venueId) return false;
          // A film asked for, and a spotlit night (spotlight.ts) offered on purpose: both stay; the person can swap it.
          return p.severity === "serious" && !(ev?.id.startsWith("movie:") && inputs.movie) && !(ev && SPOTLIGHT_EVENT_IDS.has(ev.id));
        })
        .map((p) => p.stop)
    ),
  ].slice(0, 2);
  if (!targets.length) {
    await record(problems.length ? "flagged" : "good", problems, "kept", model);
    return plan;
  }

  /*
   * Round again from the same candidates, less those venues (the first two
   * seriously flagged; one at a time left the worst in): a tenth of a
   * second. Fetching them again took ten, and a check that rebuilt a plan
   * that way pushed generation past Vercel's sixty seconds.
   *
   * And the new plan is checked too, once: it replaces the first only with
   * fewer serious problems. Taking it unseen swapped a dessert place for an
   * arcade on a first date, which fixed one thing by breaking another.
   */
  const out = new Set(targets.map((n) => plan.stops[n - 1].venue.id));
  try {
    const fewer: Candidates = {
      ...candidates,
      venues: candidates.venues.filter((v) => !out.has(v.id)),
      events: candidates.events.filter((e) => !e.venue_id || !out.has(e.venue_id)),
    };
    const again = fewer.venues.length >= 2 ? planItinerary(inputs, fewer) : null;
    if (again && again.stops.length >= plan.stops.length) {
      const second = await judge(inputs, again, Math.max(2000, budget - (Date.now() - started)));
      const serious = (ps: Problem[]) => ps.filter((p) => p.severity === "serious").length;
      if (second && serious(second.problems) < serious(problems)) {
        await record("flagged", problems, "replanned", model);
        return again;
      }
    }
  } catch {
    // The first plan stands.
  }
  await record("flagged", problems, "replan_failed", model);
  return plan;
}

/** One read of a plan: its problems, or null when no answer came in time. */
async function judge(inputs: PlanInputs, plan: PlannedItinerary, withinMs: number): Promise<{ problems: Problem[]; model: string } | null> {
  const prompt = `${describePlan(inputs, plan)}

You are checking an outing plan made by software for people in Accra, Ghana, before they see it. Would a thoughtful local friend say something is wrong? Look for: a stop that does not suit the occasion (a sports bar on an anniversary, a club for a business meeting), a place too loud to talk at for a date or meeting, the same kind of stop twice in a row (two dessert places, two dinners), a long ride for a short stop or a ride across town late at night, an odd order (dessert before dinner, coffee at midnight), and a time that does not suit the place.
What they asked for wins: if they asked for lively, dancing or club hopping, loud places and late nights are what they want, on a date too, and are never a problem; only judge noise against a plan that asked for calm or romantic, or asked for nothing and is a date or a meeting.
Only real problems. Prices, budgets and the venues' quality are not yours to judge. "serious" means you would change that stop; "minor" means worth a mention. stop is the stop's number (1 is the first). If nothing is wrong, verdict "good" and no problems.`;
  const timer = new Promise<null>((r) => setTimeout(() => r(null), withinMs));
  const r = await Promise.race([
    geminiJSON<{ verdict: string; problems: Problem[] }>({ prompt, schema: SCHEMA, parts: [], models: MODELS, timeoutMs: Math.min(6000, withinMs) }),
    timer,
  ]);
  if (!r || !r.ok) return null;
  const problems = (r.data.problems ?? []).filter((p) => p && Number.isInteger(p.stop) && p.stop >= 1 && p.stop <= plan.stops.length);
  return { problems: r.data.verdict === "good" ? problems.filter((p) => p.severity !== "serious") : problems, model: r.model };
}
