import { NextResponse } from "next/server";
import { planInputsSchema } from "@/lib/schemas";
import { fetchCandidates } from "@/lib/matching";
import {
  clockFromMinutes,
  focusesOf,
  openOnDate,
  planItinerary,
  focusVenueTypes,
  stopCountFor,
} from "@/lib/planner";
import { fallbackCopy, writePlanCopy } from "@/lib/copy";
import { assembleItinerary } from "@/lib/itinerary";
import { recordDemand, type DemandMeta } from "@/lib/demand";
import { allow, clientIp, rateKey } from "@/lib/rateLimit";
import { createCatalogClient, createServiceClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkPlan } from "@/lib/planCheck";
import { tasteFor, type Taste } from "@/lib/taste";
import { getCaller } from "@/lib/supabase/server";
import { BUDGET_MAX, estimateFor, freeToVisit } from "@/lib/budget";
import { budgetThatWorks, fillsAt } from "@/lib/budgetSearch";
import { enoughRound, movedNote, nothingRound, notPlannable, ROUND_IT_KM, shutThatDay, startThatWorks } from "@/lib/aroundPlace";
import { DEFAULT_RADIUS_KM, DEFAULT_WELLNESS_KIND, FILM_REACH_KM, REACH_FALLBACK_KM, WELLNESS_KINDS, wellnessAllowed } from "@/lib/planConstants";
import type {
  GenerateResponse,
  Itinerary,
  PlanInputs,
  Venue,
} from "@/lib/types";

const listOf = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/**
 * One more try, reaching further, before telling somebody nothing fitted.
 *
 * A thin area failed every plan outright: a first date in Aburi came back as
 * "we couldn't fill the whole evening", with a button to widen that cost a
 * tap and a second wait to reach an answer the app could have reached itself.
 * So the planner widens on its own, once, and the plan says so in the note
 * the app already shows under the total, which every build displays.
 *
 * Only for areas somebody picked. "Only these" (a reach of 0) is a choice and
 * is kept; "near me" and "anywhere" already reach as far as they mean to.
 * Null when the wider search cannot fill it either, and the caller then
 * explains the original failure as before.
 */
/*
 * Places with no menu, at an estimate (PlanInputs.estimates), offered when a
 * plan finds nothing: half the catalogue has no menu yet, so a thin area or a
 * narrow ask is often only short of priced places. Only to a build that
 * offers the switch, which sends false; an older one has no way to say yes.
 */
const withoutMenus = (inputs: PlanInputs): Extract<GenerateResponse, { status: "no_match" }>["suggestions"] =>
  inputs.estimates === false ? [{ label: "Include places without menus", action: "include_estimates" }] : [];

async function reachFurther(
  supabase: SupabaseClient,
  inputs: PlanInputs,
  requestStart: number = Date.now(),
  taste: Taste | null = null,
  /** Said first in the plan's note: why this plan is shorter than asked (lateNote). */
  lead?: string
): Promise<NextResponse<GenerateResponse> | null> {
  if (inputs.surpriseMe || inputs.near || !inputs.areaIds.length) return null;
  const chosen = inputs.radiusKm ?? DEFAULT_RADIUS_KM;
  const far = inputs.film ? FILM_REACH_KM : REACH_FALLBACK_KM;
  if (chosen === 0 || chosen >= far) return null;

  const wider: PlanInputs = { ...inputs, radiusKm: far };
  let candidates;
  try {
    candidates = await fetchCandidates(supabase, wider, { taste });
  } catch {
    return null;
  }
  if (candidates.venues.length < 2) return null;
  const first = planItinerary(wider, candidates);
  if (!first) return null;
  // A second look before it is shown (planCheck.ts): names never leave.
  const plan = await checkPlan(candidates, wider, first, createServiceClient(), requestStart);

  const outside = [
    ...new Set(
      plan.stops
        .map((s) => s.venue.areas?.name ?? "")
        .filter((name) => name && !inputs.areaNames.includes(name))
    ),
  ];

  const written = inputs.ai === false || !(await copyBudget()) ? null : await writePlanCopy(wider, plan);
  const copy = written?.ok ? written.copy : fallbackCopy(wider, plan);
  const itinerary = assembleItinerary(wider, plan, copy);
  if (outside.length) {
    // "Also" only when the plan still has a stop where they asked: a thin area
    // can end up with none of its own, and saying so is the honest version.
    const anyInside = plan.stops.some((s) => inputs.areaNames.includes(s.venue.areas?.name ?? ""));
    const here = listOf(inputs.areaNames);
    const note = anyInside
      ? `There was not enough in ${here} alone, so this plan also uses ${listOf(outside)}.`
      : `There was not enough in ${here} for this one, so it is in ${listOf(outside)}, the nearest that could fill it.`;
    itinerary.notice = note;
  }
  const missed = movieNotice(wider, plan, candidates.events) ?? eventNotice(wider, plan, candidates.events);
  if (missed) itinerary.notice = itinerary.notice ? `${missed} ${itinerary.notice}` : missed;
  if (lead) itinerary.notice = itinerary.notice ? `${lead} ${itinerary.notice}` : lead;
  return NextResponse.json({
    status: "ok",
    itinerary,
    reached: { km: far, areas: outside },
  });
}

/*
 * Never an empty plan when one can honestly be made (owner, 14 Nov 2026:
 * 22% of plan attempts in 30 days came back with nothing, most of them
 * "couldn't fill the whole evening at GHS X"). After every softer answer has
 * failed, the closest plan we can make, said plainly: the same budget across
 * the whole city first, then the same place a little dearer, then both. The
 * plan's own total is the real figure, so going over the budget is shown, never
 * hidden. Not for a free budget, a named setting, a spa or an events night,
 * which have answers of their own.
 */
const CLOSEST_MULTIPLIERS = [1.25, 1.5, 2, 2.5];

async function closestFit(
  supabase: SupabaseClient,
  inputs: PlanInputs,
  requestStart: number,
  taste: Taste | null,
  /** Said first in the plan's note: why this plan is shorter than asked (lateNote). */
  lead?: string,
  /** The place it is built around (PlanInputs.venueId): a spa or a meeting's place they chose by name has no other answer. */
  place: Venue | null = null
): Promise<NextResponse<GenerateResponse> | null> {
  if (inputs.budget <= 0 || inputs.eventNight) return null;
  if ((inputs.occasion === "business_meeting" && !place) || (inputs.wellness && wellnessAllowed(inputs) && place?.type !== "wellness")) return null;
  const city = inputs.city || "Accra";
  // "In Accra", not "Accra": the note read "wasn't enough for a whole evening Accra".
  const here = inputs.surpriseMe ? `in ${city}` : inputs.near ? "near you" : `in ${listOf(inputs.areaNames)}`;
  // Round a place, nowhere across the city is any closer a fit: only a little more money is (PlanInputs.venueId).
  const wide: PlanInputs | null = inputs.surpriseMe || inputs.venueId ? null : { ...inputs, surpriseMe: true, near: undefined };
  const budgets = [...new Set(CLOSEST_MULTIPLIERS.map((m) => Math.min(BUDGET_MAX, Math.ceil((inputs.budget * m) / 50) * 50)))].filter((b) => b > inputs.budget);

  const tries: { inputs: PlanInputs; why: "area" | "budget" }[] = [];
  if (wide) tries.push({ inputs: wide, why: "area" });
  for (const b of budgets) {
    tries.push({ inputs: { ...inputs, budget: b }, why: "budget" });
    if (wide) tries.push({ inputs: { ...wide, budget: b }, why: "budget" });
  }

  for (const t of tries) {
    // Inside the route's time: the copy and the check still need theirs.
    if (Date.now() - requestStart > 30_000) return null;
    let candidates;
    try {
      candidates = await fetchCandidates(supabase, t.inputs, { taste });
    } catch {
      continue;
    }
    if (candidates.venues.length < 2) continue;
    const first = planItinerary(t.inputs, candidates);
    if (!first) continue;
    const plan = await checkPlan(candidates, t.inputs, first, createServiceClient(), requestStart);
    const written = t.inputs.ai === false || !(await copyBudget()) ? null : await writePlanCopy(t.inputs, plan);
    const copy = written?.ok ? written.copy : fallbackCopy(t.inputs, plan);
    const itinerary = assembleItinerary(t.inputs, plan, copy);
    const total = Math.round(itinerary.est_total_ghs);
    const elsewhere = t.inputs.surpriseMe && !inputs.surpriseMe;
    itinerary.notice = place
      ? total > inputs.budget
        ? `GHS ${inputs.budget.toLocaleString()} wasn't enough for an outing around ${place.name}. This is the closest we could make, and it comes to GHS ${total.toLocaleString()}.`
        : `This is the closest we could make around ${place.name}.`
      : t.why === "area"
        ? `Nothing ${here} fit GHS ${inputs.budget.toLocaleString()} for the whole evening, so this is the closest across ${city}.`
        : total > inputs.budget
          ? `GHS ${inputs.budget.toLocaleString()} wasn't enough for a whole evening ${elsewhere ? `${here} or across ${city}` : here}. This is the closest we could make, and it comes to GHS ${total.toLocaleString()}.`
          : `This is the closest we could make${elsewhere ? ` across ${city}` : ""}.`;
    const missed = movieNotice(t.inputs, plan, candidates.events) ?? eventNotice(t.inputs, plan, candidates.events);
    if (missed) itinerary.notice = `${missed} ${itinerary.notice}`;
    if (lead) itinerary.notice = `${lead} ${itinerary.notice}`;
    return NextResponse.json({ status: "ok", itinerary });
  }
  return null;
}

/*
 * A late start keeps to the two hours still open, all the way down (owner,
 * 19 Dec 2026). The shorter evening was always tried first, but the last
 * retries went back to the four hours asked for. On Christmas night from
 * 23:30 that meant places open until half past three, so nothing fitted at
 * any budget, while the two hours that are open fitted at GHS 550.
 */
function lateStart(inputs: PlanInputs): boolean {
  const [h, m] = inputs.startTime.split(":").map(Number);
  return h * 60 + m >= 20 * 60 && inputs.hours > 2;
}
const lateNote = (startTime: string) => `Most places close not long after ${startTime}, so this plan covers the two hours that are still open.`;

type Suggestion = Extract<GenerateResponse, { status: "no_match" }>["suggestions"][number];

/** The old guess, half as much again: only for when there was no time left to find the real figure. */
const guessedNudge = (budget: number) => Math.min(BUDGET_MAX, Math.max(200, Math.ceil((budget * 1.5) / 50) * 50));

/**
 * The budget button, at a figure that works (budgetThatWorks): none when no
 * budget would, and the old guess only when there was no time to look.
 */
function raiseTo(found: number | null | undefined, budget: number): Suggestion[] {
  if (found === null) return [];
  const to = found ?? guessedNudge(budget);
  return to > budget ? [{ label: `Nudge budget to GHS ${to.toLocaleString()}`, action: "raise_budget", value: to }] : [];
}

/**
 * The last answer, when every retry has failed: what would fill it, found by
 * trying (owner, 19 Dec 2026). It used to say "the spots there run pricier"
 * and offer half as much again, which sent somebody in Cape Coast round
 * nine budgets to GHS 10,000 in a town where we price one place.
 *
 * Searched across the whole city, because that is the retry's own first
 * move (closestFit), and above two and a half times the budget, which
 * closestFit has already tried. When no budget fills it, the gap is ours and
 * is said so, with "places without menus" only if that would fill it.
 */
async function nothingFits(
  supabase: SupabaseClient,
  inputs: PlanInputs,
  areaLabel: string,
  requestStart: number,
  taste: Taste | null
): Promise<NextResponse<GenerateResponse>> {
  const city = inputs.city || "Accra";
  // Round a place it is looked for as far as the plan would reach, never across the city from it.
  const wide: PlanInputs = inputs.venueId ? { ...inputs, radiusKm: REACH_FALLBACK_KM } : { ...inputs, surpriseMe: true, near: undefined };
  const tried = inputs.budget > 0 ? Math.ceil((inputs.budget * 2.5) / 50) * 50 : 0;
  const found = await budgetThatWorks(supabase, wide, tried, requestStart, taste);
  // A free plan skips closestFit, so for one, the whole city is still untried.
  const widen: Suggestion[] =
    inputs.surpriseMe || inputs.venueId || (inputs.budget > 0 && found !== undefined) ? [] : [{ label: `Look across all of ${city}`, action: "widen_area" }];
  const headline = `We couldn't ${inputs.venueId ? `build an outing around ${areaLabel}` : `fill the whole evening in ${areaLabel}`} ${inputs.budget > 0 ? `at GHS ${inputs.budget.toLocaleString()}` : "for free"}.`;

  if (found === undefined) {
    return NextResponse.json({
      status: "no_match",
      headline,
      message: "Honestly? The spots there run pricier. Try one of these:",
      suggestions: [...widen, ...raiseTo(undefined, inputs.budget), ...withoutMenus(inputs)],
    });
  }
  if (found !== null) {
    return NextResponse.json({
      status: "no_match",
      headline,
      message: `GHS ${found.toLocaleString()} is the least we found that fills it.`,
      suggestions: [...raiseTo(found, inputs.budget), ...widen, ...withoutMenus(inputs)],
    });
  }
  const estimatesWould = inputs.estimates === false && (await fillsAt(supabase, { ...wide, estimates: true, budget: BUDGET_MAX }, requestStart, taste)) === true;
  return NextResponse.json({
    status: "no_match",
    headline: `We don't hold enough prices in ${city} for this one yet.`,
    message:
      "No budget would fill it there today, so raising yours won't help." +
      (estimatesWould ? " Places without menus can, at an estimate." : " We're adding menus every week."),
    suggestions: [...widen, ...(estimatesWould ? withoutMenus(inputs) : [])],
  });
}

/**
 * Build a plan.
 *
 * Selection and arithmetic happen in planItinerary; the model is asked only
 * for the words. That removed the corrective retry loop entirely, a budget
 * cannot be exceeded by a step that never computes it, and cut the prompt
 * from the whole candidate catalogue down to the two or three chosen stops.
 */
export const maxDuration = 60;

/** Said plainly, because the shortage is ours rather than the user's. */
const FOCUS_SHORTFALL: Record<string, string> = {
  drinks: "We do not have enough priced bars in the catalog yet for a drinks-only night.",
  food: "We do not have enough priced places to eat for a food-only day just yet.",
  activities: "We do not have enough priced activities in the catalog yet for a full day of them.",
  everything: "We could not fill the whole evening.",
};

/**
 * The route, with an anonymous note of what was asked and how it went
 * (migration 0065), taken from the answer itself so every exit is covered.
 * Awaited, because a serverless function may stop the moment it has replied,
 * and an insert is a few milliseconds.
 */
export async function POST(req: Request): Promise<NextResponse<GenerateResponse>> {
  const copy = req.clone();
  const meta = await demandMeta(req).catch(() => null);
  /*
   * A ceiling, not a meter (0098): thirty plans an hour for one person or
   * phone and two hundred for one network address, which many people share
   * on Ghana's mobile networks. The team is not counted.
   */
  if (meta && !meta.team) {
    const ip = clientIp(req);
    const ok =
      (!meta.who || (await allow(rateKey("gen:who", meta.who), 3600, 30))) &&
      (!ip || (await allow(rateKey("gen:ip", ip), 3600, 200)));
    if (!ok) {
      return NextResponse.json(
        { status: "error", message: "That's a lot of plans in a short time. Give it a few minutes, then try again." },
        { status: 429 }
      );
    }
  }
  const res = await orWithoutIt(await generate(req), copy.clone());
  try {
    const parsed = planInputsSchema.safeParse(await copy.json());
    if (parsed.success) await recordDemand(parsed.data as PlanInputs, (await res.clone().json()) as GenerateResponse, meta ?? undefined);
  } catch {
    /* never a failed plan over statistics */
  }
  return res;
}

/**
 * A plan around a place (PlanInputs.venueId) that could not be made always
 * offers the outing without it, whichever of the answers below it got.
 */
async function orWithoutIt(res: NextResponse<GenerateResponse>, req: Request): Promise<NextResponse<GenerateResponse>> {
  try {
    const body = (await res.clone().json()) as GenerateResponse;
    if (body.status !== "no_match" || body.suggestions.some((s) => s.action === "clear_venue")) return res;
    const parsed = planInputsSchema.safeParse(await req.json());
    if (!parsed.success || !parsed.data.venueId) return res;
    return NextResponse.json({ ...body, suggestions: [...body.suggestions, { label: "Plan without it", action: "clear_venue" }] });
  } catch {
    return res;
  }
}

/**
 * Six hundred written descriptions an hour across everybody (0098). Past it
 * the plan is the same and its words come from the plan itself (fallbackCopy),
 * so a flood costs nothing at Anthropic and nobody goes without a plan.
 */
const copyBudget = () => allow("gen:copy:all", 3600, 600);

/**
 * Who asked and on what, for the plan log (0097): the account or the phone,
 * whether it is a team login, and the platform and build the app says.
 * The website sends no headers, so it is the web.
 */
async function demandMeta(req: Request): Promise<DemandMeta> {
  const device = req.headers.get("x-duro-device");
  const said = req.headers.get("x-duro-platform");
  const platform = said === "ios" || said === "android" ? said : device ? null : "web";
  const appVersion = req.headers.get("x-duro-version")?.slice(0, 32) || null;
  const caller = await getCaller(req).catch(() => null);
  let team = false;
  if (caller && !caller.anonymous) {
    const db = createServiceClient();
    const [{ data: me }, { count }] = await Promise.all([
      db.from("profiles").select("is_admin").eq("id", caller.id).maybeSingle(),
      db.from("staff_roles").select("user_id", { count: "exact", head: true }).eq("user_id", caller.id),
    ]);
    team = Boolean((me as { is_admin?: boolean } | null)?.is_admin) || (count ?? 0) > 0;
  }
  const who = caller && !caller.anonymous ? `u:${caller.id}` : device && /^[A-Za-z0-9_-]{6,64}$/.test(device) ? `d:${device}` : null;
  return { who, team, platform, appVersion };
}

async function generate(req: Request): Promise<NextResponse<GenerateResponse>> {
  // For the plan check's time budget (planCheck.ts).
  const requestStart = Date.now();
  let inputs: PlanInputs;
  try {
    inputs = planInputsSchema.parse(await req.json()) as PlanInputs;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid plan inputs." }, { status: 400 });
  }

  // The catalogue, the same for everybody, remembered for a few minutes (catalogCache.ts).
  const supabase = createCatalogClient();

  /*
   * Who is asking, so the plan can lean towards what they keep (taste.ts):
   * the account when the app sends its token, otherwise the phone's random
   * id. Either missing is fine; a failure here costs the plan its tilt and
   * nothing else.
   */
  const caller = req.headers.get("authorization") ? await getCaller(req).catch(() => null) : null;
  const taste = await tasteFor(createServiceClient(), {
    userId: caller && !caller.anonymous ? caller.id : null,
    deviceId: req.headers.get("x-duro-device"),
  }).catch(() => null);

  let candidates;
  try {
    candidates = await fetchCandidates(supabase, inputs, { taste });
  } catch (e) {
    console.error("candidate fetch failed", e);
    return NextResponse.json(
      { status: "error", message: "We couldn't reach the venue catalog." },
      { status: 500 }
    );
  }

  // Nothing in the catalog at all, blaming the user's budget here is simply
  // wrong, and used to send people round a loop raising it against an empty
  // table.
  // The plan's own city, in every message below: a Kumasi plan is not told about Accra.
  const city = inputs.city || "Accra";

  if (candidates.totalActiveVenues < 2) {
    return NextResponse.json({
      status: "no_match",
      headline: `We are still building the ${city} catalogue.`,
      message:
        "There are not enough venues loaded yet to plan a real evening, and we will not invent one. Check back shortly.",
      suggestions: [],
    });
  }

  /*
   * "Plan around it" on a place's page (owner, 1 Jan 2027). The place is the
   * reason for the plan, so when it is not among what can be planned at all,
   * that is the answer, by name, before anything about areas or money.
   */
  const place = inputs.venueId ? candidates.venues.find((v) => v.id === inputs.venueId) ?? null : null;
  for (const km of place && !inputs.radiusKm ? ROUND_IT_KM : []) {
    if (enoughRound(place!, candidates)) break;
    const further = await fetchCandidates(supabase, { ...inputs, radiusKm: km }, { taste }).catch(() => null);
    if (!further) break;
    inputs = { ...inputs, radiusKm: km };
    candidates = further;
  }
  if (inputs.venueId && !place && !inputs.eventNight) {
    const { data } = await supabase
      .from("venues")
      .select("id,name,type,price_band,is_free,min_party_size,max_party_size,avg_cost_per_person_ghs,price_source,price_spread")
      .eq("is_active", true)
      .eq("id", inputs.venueId)
      .limit(1);
    const row = (data?.[0] ?? null) as Parameters<typeof notPlannable>[0] & Parameters<typeof estimateFor>[0] | null;
    return NextResponse.json(notPlannable(row, inputs, Boolean(row && estimateFor(row, false))));
  }

  const areaLabel = inputs.surpriseMe ? city : inputs.areaNames.join(" & ");

  /*
   * A budget of nothing, checked before anything blames the budget.
   *
   * Zero means free, and free is a claim about a venue that somebody has to
   * have made: a place with no prices on file is withheld rather than shown as
   * free, because planning a free visit to somewhere that charges is how a
   * plan lies about what an evening costs. So only rows flagged is_free can
   * carry a stop here, and a plan needs two of them.
   *
   * Checked here rather than after planning, because an empty shortlist falls
   * into the message below, which says "the spots there run pricier" and
   * offers to raise a budget that is already at its floor. That is both wrong
   * and a loop with no exit: nothing they change about their answers will
   * conjure a free venue into the catalogue.
   */
  if (inputs.budget <= 0) {
    const free = candidates.venues.filter((v) => freeToVisit(v)).length;
    if (free < 2) {
      const reached = await reachFurther(supabase, inputs, requestStart, taste);
      if (reached) return reached;
      // The least that fills it, across the city, rather than a GHS 200 that might not (budgetThatWorks).
      const found = await budgetThatWorks(supabase, { ...inputs, surpriseMe: true, near: undefined }, 0, requestStart, taste);
      return NextResponse.json({
        status: "no_match",
        headline:
          free === 0
            ? `We have no free places recorded in ${areaLabel} yet.`
            : `We only have one free place recorded in ${areaLabel}.`,
        message:
          "A day out can genuinely cost nothing, but we will not put a venue in a free plan until somebody has confirmed it is free. That is a gap in our catalogue rather than in your answers" +
          (found === null ? "." : ", and a small budget opens up the rest of it."),
        suggestions: [
          ...(inputs.surpriseMe
            ? []
            : ([{ label: `Look across all of ${city}`, action: "widen_area" }] as const)),
          ...raiseTo(found, 0),
        ],
      });
    }
  }

  // A late start's retries keep to the two hours still open (lateStart).
  let retry: PlanInputs = lateStart(inputs) && !inputs.eventNight ? { ...inputs, hours: 2 } : inputs;
  let lead = retry !== inputs ? lateNote(inputs.startTime) : undefined;

  if (candidates.venues.length < 2) {
    if (place) return NextResponse.json(nothingRound(place));
    const reached = await reachFurther(supabase, retry, requestStart, taste, lead);
    if (reached) return reached;
    const closest = await closestFit(supabase, retry, requestStart, taste, lead);
    if (closest) return closest;
    /*
     * The whole city already searched and still nothing: a city we are only
     * starting on. Said as that, with no "widen" to tap, because widening a
     * search that already covers the city would only come back here.
     */
    if (inputs.surpriseMe) {
      return NextResponse.json({
        status: "no_match",
        headline: `We're still adding places in ${city}.`,
        message: `There aren't enough priced places in ${city} yet to build an evening, and we won't invent one. We're adding more every week.`,
        suggestions: withoutMenus(inputs),
      });
    }
    return nothingFits(supabase, retry, areaLabel, requestStart, taste);
  }

  // As asked, whatever a softer answer below changes: what is missing from the plan is judged against this.
  const asked = inputs;
  let plan = planItinerary(inputs, candidates);

  /*
   * Round a place that is shut at the time they gave: the nearest start it
   * can be had at, said plainly, and everything below is then about that
   * start. Shut all day is an answer of its own, with the next day it opens.
   */
  let moved: string | null = null;
  const answered = async (res: NextResponse<GenerateResponse>): Promise<NextResponse<GenerateResponse>> => {
    if (!moved) return res;
    const body = (await res.json()) as GenerateResponse;
    return NextResponse.json(body.status === "ok" ? { ...body, moved: { startTime: inputs.startTime } } : body, { status: res.status });
  };
  // Not while the two hours a late start still has would do it: that is the softer answer below, at the time they gave.
  if (!plan && place && !inputs.eventNight && !(lateStart(inputs) && planItinerary({ ...inputs, hours: 2 }, candidates))) {
    const start = startThatWorks(inputs, candidates);
    if (!start) return NextResponse.json(enoughRound(place, candidates) ? shutThatDay(place, inputs, candidates) : nothingRound(place));
    if (start !== inputs.startTime) {
      moved = movedNote(place, inputs, start);
      inputs = { ...inputs, startTime: start };
      retry = lateStart(inputs) ? { ...inputs, hours: 2 } : inputs;
      lead = retry !== inputs ? `${moved} ${lateNote(start)}` : moved;
      plan = planItinerary(inputs, candidates);
    }
  }

  /*
   * A night of events that the day cannot fill (eventNight.ts). Said as that,
   * and the ordinary evening offered instead, before the reach and the budget
   * nudges below, which are about places rather than events.
   */
  if (!plan && inputs.eventNight) {
    return NextResponse.json({
      status: "no_match",
      headline: `No events fit ${inputs.startTime} to ${endClock(inputs)} that day.`,
      message: "Most listings are in the day, and an evening one needs a price on file before we plan it. Try earlier, another day, or a mixed evening.",
      suggestions: [
        { label: "Plan a bit of everything instead", action: "clear_event_night" },
        ...(inputs.budget > 0 ? [] : [{ label: "Nudge budget to GHS 200", action: "raise_budget" as const, value: 200 }]),
      ],
    });
  }

  /*
   * Two softer answers before saying no (owner, 5 Nov 2026, after reading
   * the week's failed plans):
   * - A late start, when most places shut not long after: the part of the
   *   night that is still open, two hours, and the plan says so. A birthday
   *   from 21:30 asking for calm got nothing, because calm places close by 23.
   * - A budget that fits one good stop but not two: that stop, said plainly,
   *   rather than nothing. A first date at GHS 300 for two failed while the
   *   same plan at 450 had two stops.
   * Only when the full plan failed, so every plan that works is unchanged.
   */
  let softer: string | null = null;
  if (!plan && !inputs.eventNight) {
    if (lateStart(inputs)) {
      const shorter: PlanInputs = { ...inputs, hours: 2 };
      const p = planItinerary(shorter, candidates);
      if (p) {
        plan = p;
        inputs = shorter;
        softer = lateNote(inputs.startTime);
      }
    }
    // Not for a film picked on its own page: the film alone is no plan, so a little more for a meal beside it is tried first, below.
    if (!plan && inputs.budget > 0 && inputs.stops !== 1 && !inputs.film) {
      const one: PlanInputs = { ...inputs, stops: 1 };
      const p = planItinerary(one, candidates);
      if (p) {
        plan = p;
        inputs = one;
        softer = `GHS ${inputs.budget.toLocaleString()} fits one good stop rather than a whole evening, so here it is. A little more opens up a second.`;
      }
    }
  }

  /*
   * Round an event, and the outing came out without it: fewer stops are tried
   * before that is accepted (2 Jan 2027). Pilates and brunch at GHS 390 each
   * left no room for two more stops at GHS 1,400, so the plan was two others
   * and not the thing they had pressed "Plan around it" on.
   */
  const theirs = (p: { stops: { event?: { id: string } | null }[] } | null) => Boolean(p?.stops.some((s) => s.event?.id === inputs.eventId));
  const wantedEvent = inputs.eventId && !inputs.eventNight ? candidates.events.find((e) => e.id === inputs.eventId) : undefined;
  if (plan && wantedEvent && !theirs(plan)) {
    for (let stops = plan.stops.length - 1; stops > 0; stops--) {
      const fewer: PlanInputs = { ...inputs, stops };
      const p = planItinerary(fewer, candidates);
      if (!p || !theirs(p)) continue;
      // Said when it is all there is, or fewer than they asked for.
      if (stops === 1) softer = `${shortTitle(wantedEvent.title)} takes up this budget and time, so it is the whole plan. A little more of either opens up a second stop.`;
      else if ((asked.stops ?? 0) > stops) softer = `There is room for ${stops} stops with ${shortTitle(wantedEvent.title)} among them. A bigger budget or a longer outing opens up more.`;
      plan = p;
      inputs = fewer;
      break;
    }
  }

  // No arrangement of real venues fits, so say so rather than trimming into
  // something nobody would want. First, the next neighbourhood over.
  if (!plan) {
    const reached = await reachFurther(supabase, retry, requestStart, taste, lead);
    if (reached) return answered(reached);
    // Only when there is wider to go: the whole city searched already has no further to widen, and a place does not move.
    const widen: Suggestion[] = inputs.surpriseMe || place ? [] : [{ label: `Look across all of ${city}`, action: "widen_area" }];

    /*
     * A narrowed focus usually fails for a different reason than money: we
     * hold too few priced venues of that kind. Blaming the budget there sends
     * someone to raise a number that was never the problem, so the shortage is
     * named and dropping the focus is offered as the fix that would work.
     */
    /*
     * Being shut is checked before money, because it is the one reason a
     * budget can never fix. Bliss closes every Monday and Game It Up shuts at
     * 21:00 seven days a week, so a late Monday plan can fail with a full
     * catalogue and plenty of money, and telling that person to spend more
     * sends them round a loop with no exit.
     */
    /*
     * Only when most really are shut (owner, 19 Dec 2026). Ho was told most
     * of its places were closed on a Saturday at 17:30 when one of the two we
     * price was: a thin catalogue, not the clock. And "places without menus"
     * is kept here, which would have planned Ho at the budget it was given.
     */
    const hours = openOnDate(candidates.venues, inputs.date, inputs.startTime, inputs.hours);
    const reachable = hours.open + hours.unknown;
    if (hours.closed > reachable && reachable < stopCountFor(inputs.hours, focusesOf(inputs), inputs.vibes, inputs.stops)) {
      const weekday = new Date(`${inputs.date}T12:00:00`).toLocaleDateString("en-GB", {
        weekday: "long",
      });
      return NextResponse.json({
        status: "no_match",
        headline: `Most places ${place ? `near ${place.name}` : `in ${areaLabel}`} are closed ${weekday} at ${inputs.startTime}.`,
        message:
          "Nothing to do with your budget. Another day or an earlier start would both work.",
        suggestions: [...widen, ...withoutMenus(inputs)],
      });
    }

    /*
     * A spa that would not fit is its own answer, and it comes first.
     *
     * The alternative was quietly planning the evening without it, which is
     * the app deciding the one thing somebody asked for did not matter. So say
     * what happened and offer the evening without it as a choice.
     */
    // Not when the spa is the place itself: that is answered as any other place is, below.
    if (inputs.wellness && wellnessAllowed(inputs) && place?.type !== "wellness") {
      // The least that fits the spa and the evening together: a spa date at GHS 800 was offered 1,200 and needed about 1,800.
      const found = await budgetThatWorks(supabase, retry, retry.budget, requestStart, taste);
      return NextResponse.json({
        status: "no_match",
        headline:
          (inputs.wellnessKind ?? DEFAULT_WELLNESS_KIND) === "any"
            ? "We could not fit a spa into this one."
            : `We could not fit a ${(
                WELLNESS_KINDS.find((k) => k.id === (inputs.wellnessKind ?? DEFAULT_WELLNESS_KIND))?.label ?? "spa"
              ).toLowerCase()} into this one.`,
        message:
          "Either no spa we hold offers it then, or the treatment and the rest of the evening do not fit the budget together. We would rather say so than book a different treatment without telling you." +
          (typeof found === "number" ? ` At GHS ${found.toLocaleString()} both fit.` : ""),
        suggestions: [{ label: "Plan it without the spa", action: "clear_wellness" }, ...raiseTo(found, inputs.budget)],
      });
    }

    /*
     * A meeting's one place was named, and the planner no longer substitutes
     * another kind for it, so when none fits the answer names what was asked
     * for. "We couldn't fill the whole evening" is the wrong sentence for a
     * coffee.
     */
    if (inputs.occasion === "business_meeting" && !place) {
      const kind = { cafe: "cafe", lounge: "lounge", restaurant: "restaurant" }[
        inputs.occasionDetail?.setting ?? "cafe"
      ] ?? "cafe";
      const found = await budgetThatWorks(supabase, retry, retry.budget, requestStart, taste);
      return NextResponse.json({
        status: "no_match",
        headline: `No ${kind} we hold fits GHS ${inputs.budget} for ${inputs.partySize}.`,
        message: `Either none is open then or the order for everyone runs over. We would rather say so than put the meeting somewhere that is not a ${kind}.`,
        suggestions: [...raiseTo(found, inputs.budget), ...widen, ...withoutMenus(inputs)],
      });
    }

    const narrowed = focusesOf(inputs);
    const focusTypes = focusVenueTypes(narrowed);
    if (focusTypes.length) {
      const available = candidates.venues.filter((v) => focusTypes.includes(v.type)).length;
      /*
       * Measured against the stops this outing actually needs, not a flat
       * floor: two bowling alleys are plenty for a short afternoon and not
       * enough for a full day, and the earlier fixed threshold of two let the
       * second case fall through to a message about money.
       */
      if (available < stopCountFor(inputs.hours, focusesOf(inputs), inputs.vibes, inputs.stops)) {
        return NextResponse.json({
          status: "no_match",
          headline:
            narrowed.length === 1
              ? FOCUS_SHORTFALL[narrowed[0]]
              : "We do not have enough priced places of those kinds in the catalogue yet.",
          message:
            "That is a gap in our catalog, not in your budget, we would rather say so than send you somewhere that does not fit.",
          suggestions: [
            { label: "Plan a bit of everything instead", action: "clear_focus" }, ...widen,
            ...withoutMenus(inputs),
          ],
        });
      }
    }

    const closest = await closestFit(supabase, retry, requestStart, taste, lead, place);
    if (closest) return answered(closest);

    /*
     * A film picked on its own page that nothing nearer, further or dearer
     * could be planned with: the film by itself when the budget holds it, or
     * else the rest of the outing without it. Either way the plan says so.
     */
    if (inputs.film) {
      const alone: PlanInputs = { ...retry, stops: 1 };
      const without: PlanInputs = { ...retry, film: undefined, showing: undefined, movie: false };
      const film = inputs.stops === 1 ? null : planItinerary(alone, candidates);
      plan = film ?? planItinerary(without, candidates);
      if (film) softer = `GHS ${inputs.budget.toLocaleString()} fits the film and not a meal as well, so here is the film. A little more opens up both.`;
      if (plan) inputs = film ? alone : without;
    }
    if (!plan) return nothingFits(supabase, retry, place?.name ?? areaLabel, requestStart, taste);
  }

  // The plan is already valid at this point, so failing the request over prose
  // would throw away a working itinerary.
  /*
   * Not a word of it to Anthropic without permission. The person declined
   * sending their answers to a third-party AI (guideline 5.1.2(i)), so the
   * description is written from the plan itself, here, with no model call.
   */
  // A second look before it is shown (planCheck.ts): names never leave.
  plan = await checkPlan(candidates, inputs, plan, createServiceClient(), requestStart);

  const written = inputs.ai === false || !(await copyBudget()) ? null : await writePlanCopy(inputs, plan);
  const copy = written?.ok ? written.copy : fallbackCopy(inputs, plan);

  const itinerary = assembleItinerary(inputs, plan, copy);
  if (moved || softer) itinerary.notice = [moved, softer].filter(Boolean).join(" ");
  const missed = movieNotice(asked, plan, candidates.events) ?? eventNotice(asked, plan, candidates.events);
  if (missed) itinerary.notice = missed;
  // Fewer events than the evening has room for: said, not padded with a dinner.
  const wanted = (plan as { wanted?: number }).wanted;
  if (inputs.eventNight && wanted && plan.stops.length < wanted) {
    itinerary.notice = `Only ${plan.stops.length === 1 ? "one event fits" : `${plan.stops.length} events fit`} this evening, so that is the night. We have not filled the gaps with a dinner or a bar.`;
  }
  return answered(NextResponse.json({ status: "ok", itinerary }));
}

/** When the outing ends, as a clock: "23:00". */
function endClock(inputs: PlanInputs): string {
  const [h, m] = inputs.startTime.split(":").map(Number);
  const end = (h * 60 + m + Math.round(inputs.hours * 60)) % 1440;
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

/** An event's name in the middle of a sentence: some are a sentence themselves. */
const shortTitle = (title: string) => (title.length <= 52 ? title : `${title.slice(0, 50).replace(/\s+\S*$/, "")}…`);

/**
 * The event, or the activity, this plan was asked to be built around
 * (PlanInputs.eventId) is not in it: say so by its name, and what would put it
 * there. It came back without a word, as if "Plan around it" had done nothing.
 */
function eventNotice(
  inputs: PlanInputs,
  plan: { stops: { event?: { id: string } | null }[] },
  onThatDay: { id: string; title: string; start_time: string | null }[]
): string | null {
  if (!inputs.eventId || plan.stops.some((s) => s.event?.id === inputs.eventId)) return null;
  const event = onThatDay.find((e) => e.id === inputs.eventId);
  if (!event) return "What you wanted to plan around isn't on that day, so it isn't in this plan.";
  const name = shortTitle(event.title);
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const at = event.start_time ? minutes(event.start_time) : null;
  const from = minutes(inputs.startTime);
  if (at !== null && (at < from - 30 || at >= from + Math.round(inputs.hours * 60)))
    return `${name} starts at ${clockFromMinutes(at)}, ${at < from ? "before" : "after"} this plan's hours, so it isn't in it. Another start time would fit it in.`;
  return `${name} doesn't fit this budget and time, so it isn't in this plan. A bigger budget usually makes room.`;
}

/**
 * A film was asked for and none is in the plan: say so, and why it usually
 * is. Without it the plan quietly reads as if the question had been ignored.
 */
function movieNotice(
  inputs: PlanInputs,
  plan: { stops: { event?: { id: string; start_time?: string | null } | null }[] },
  /** What is on that day, every film's showings among it (fetchCandidates). */
  onThatDay: { film_slug?: string }[]
): string | null {
  const film = plan.stops.find((s) => s.event?.id.startsWith("movie:"))?.event;
  // The film they picked, at another time than the showing they picked: said, not left for them to notice at the door.
  if (film && inputs.film && inputs.showing && film.id !== `movie:${inputs.showing}` && film.start_time) {
    const [h, m] = film.start_time.split(":").map(Number);
    return `The showing you picked could not be fitted into this outing, so it has the ${clockFromMinutes(h * 60 + m)} one instead.`;
  }
  if (!inputs.movie || film) return null;
  // Built round one film (PlanInputs.film): not on that day at all, or none of its showings could be reached or paid for.
  if (inputs.film)
    return onThatDay.some((e) => e.film_slug === inputs.film)
      ? "No showing of that film fits this time and budget, so it is not in this plan. Try another time."
      : "That film has no showing left on this day, so it is not in this plan. Its page has the days it is on.";
  const which = inputs.movieGenres?.length ? `${inputs.movieGenres.join(" or ").toLowerCase()} ` : "";
  return `No ${which}showing at Silverbird fits this evening and budget, so there is no film in this plan. Try another time, genre or day.`;
}
