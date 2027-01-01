import { z } from "zod";
import { BUDGET_MAX, BUDGET_MIN } from "./budget";

export const planInputsSchema = z.object({
  // Caps here and on vibes and occasionDetail are generous for any real plan.
  // /api/generate is unauthenticated and these go into a paid prompt and into
  // plan_demand, so without a ceiling a request could be as big as it liked.
  areaIds: z.array(z.string().uuid()).max(300).default([]),
  areaNames: z.array(z.string().max(80)).max(300).default([]),
  surpriseMe: z.boolean().default(false),
  partySize: z.number().int().min(1).max(20).default(2),
  companions: z.array(z.string().max(60)).max(20).default([]),
  budget: z.number().min(BUDGET_MIN).max(BUDGET_MAX),
  // Optional, so a plan posted by an older build of the app still validates.
  // A zero budget counts as driving regardless; see isDriving in budget.ts.
  driving: z.boolean().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  hours: z.number().min(1).max(12),
  // Optional: a plan built before this was asked carries no value, and the
  // planner falls back to reading it off the duration.
  /*
   * Zero and one are both answers, and the floor was wrong for both.
   *
   * One is a business meeting. Zero is "up to you" -- it is what STOP_OPTIONS
   * has always carried for that choice, so the questionnaire could always
   * produce it, and this schema has always refused it. It went unnoticed while
   * the field was usually absent; defaultStopsFor then started writing the 0
   * out explicitly on every occasion change, which turned a latent bug into
   * every plan failing with "Invalid plan inputs".
   *
   * The planner already reads it correctly: 0 is falsy, so stopCountFor falls
   * through to inferring from the hours, which is exactly what "up to you"
   * means.
   */
  stops: z.number().int().min(0).max(5).optional(),
  alcohol: z.enum(["either", "none"]).optional(),
  /*
   * None is an answer. The vibe became an optional step on 8 Oct, so "Build
   * plan now" before reaching it sends an empty list, and min(1) here turned
   * every plan built that way into "Invalid plan inputs": a graduation at
   * Atomic Junction, then the same with Surprise me. The planner, the copy
   * and Duro bot's plans all already read an empty list as "no preference".
   */
  vibes: z.array(z.string().max(60)).max(3).default([]),
  // Defaulted rather than required: a plan posted by an older build of the
  // app still has to be plannable.
  focus: z.enum(["everything", "food", "drinks", "activities"]).default("everything"),
  focuses: z.array(z.enum(["food", "drinks", "activities"])).max(2).optional(),
  // Defaulted, so a plan posted by an older build of the app still validates.
  cuisine: z.enum(["either", "local", "continental"]).default("either"),
  formality: z.enum(["either", "casual", "fancy"]).default("either"),
  occasion: z.enum([
    "first_date",
    "anniversary",
    "date_night",
    "friend_outing",
    "birthday",
    "graduation",
    "celebration",
    "solo_day",
    /*
     * Kept in step with the Occasion union by hand, and this is the copy that
     * bites: an occasion missing here is rejected at the door with "Invalid
     * plan inputs", however well the planner would have handled it. Both of
     * these were added to the type, the constants, the themes, the mascots and
     * the planner, and would still have failed on every request.
     */
    "business_meeting",
    "family_day",
  ]),
  occasionDetail: z
    .record(z.string().max(60), z.string().max(300))
    .refine((d) => Object.keys(d).length <= 40, "Too many details")
    .default({}),
  // Optional: absent is mixed, and a build from before the question sends none.
  crew: z.enum(["mixed", "ladies", "guys"]).optional(),
  // Both optional, so a plan posted by an older build still validates.
  city: z.string().max(60).optional(),
  wellness: z.boolean().optional(),
  wellnessKind: z.enum(["massage", "facial", "nails", "any"]).optional(),
  radiusKm: z.number().min(0).max(20).optional(),
  near: z.object({ lat: z.number().min(4).max(12), lng: z.number().min(-4).max(2) }).optional(),
  wellnessKinds: z.array(z.enum(["massage", "facial", "nails"])).max(3).optional(),
  movie: z.boolean().optional(),
  // A night of events only (eventNight.ts). Absent from older builds.
  eventNight: z.boolean().optional().catch(undefined),
  // Plan around this event (types.ts PlanInputs.eventId).
  eventId: z.string().uuid().optional().catch(undefined),
  // Plan around this place (types.ts PlanInputs.venueId). Absent from older builds.
  venueId: z.string().uuid().optional().catch(undefined),
  movieGenres: z.array(z.string().regex(/^[A-Za-z -]{1,24}$/)).max(12).optional().catch(undefined),
  // One film, and the showing of it they picked (types.ts PlanInputs.film). Absent from older builds.
  film: z.string().regex(/^[a-z0-9-]{1,120}$/).optional().catch(undefined),
  showing: z.string().uuid().optional().catch(undefined),
  ai: z.boolean().optional(),
  // Which entry point started the plan (0085). Lenient: a value this server
  // does not know is dropped, never a reason to refuse the plan.
  entry: z.string().regex(/^[a-z_]{1,32}$/).optional().catch(undefined),
  // Whether the budget was moved off its starting figure (0097); counting only.
  budgetChosen: z.boolean().optional().catch(undefined),
  // What they do not eat (Diet); an unknown word drops the list rather than the plan.
  diet: z.array(z.enum(["vegetarian", "vegan", "no_pork", "no_beef", "no_seafood"])).max(5).optional().catch(undefined),
  // Places with no menu, at an estimate (29 Oct 2026). Absent from older builds.
  estimates: z.boolean().optional().catch(undefined),
  // "I'm visiting Ghana" (0106): sights charge their visitor price where one is known. Absent from older builds.
  visitor: z.boolean().optional().catch(undefined),
  partner: z.object({
    name: z.string().max(60).default(""),
    gender: z.enum(["unspecified", "female", "male"]).default("unspecified"),
    food: z.string().max(300).default(""),
    place: z.string().max(300).default(""),
    interests: z.string().max(300).default(""),
    avoid: z.string().max(500).default(""),
  }),
});

export const itineraryOrderSchema = z.object({
  item: z.string(),
  qty: z.number().int().min(1).max(10),
  price_ghs: z.number().min(0),
});

export const itineraryStopSchema = z.object({
  venue_id: z.string(),
  kind: z.enum(["venue", "event"]).default("venue"),
  name: z.string(),
  area: z.string(),
  arrival_time: z.string(),
  duration_mins: z.number().min(15).max(360),
  label: z.string(),
  what_to_do: z.string().default(""),
  orders: z.array(itineraryOrderSchema).default([]),
  est_cost_ghs: z.number().min(0),
  why_this_fits: z.string(),
  image_url: z.string().nullable().default(null),
  google_maps_url: z.string().nullable().optional(),
  reservation_required: z.boolean().optional(),
  reservation_requested: z.boolean().optional(),
  alternates: z
    .array(
      z.object({
        venue_id: z.string(),
        name: z.string(),
        area: z.string(),
        image_url: z.string().nullable().default(null),
        google_maps_url: z.string().nullable().default(null),
        reservation_required: z.boolean().default(false),
        orders: z.array(itineraryOrderSchema).default([]),
        est_cost_ghs: z.number().min(0),
        why_this_fits: z.string().default(""),
      })
    )
    .optional(),
});

export const itinerarySchema = z.object({
  title: z.string(),
  date: z.string(),
  summary_route: z.string(),
  stops: z.array(itineraryStopSchema).min(2).max(4),
  hops: z
    .array(
      z.object({
        from: z.string(),
        to: z.string(),
        mins: z.number(),
        cost_ghs: z.number(),
      })
    )
    .default([]),
  food_total_ghs: z.number(),
  transport_total_ghs: z.number(),
  est_total_ghs: z.number(),
  budget_note: z.string().nullable().default(null),
  notice: z.string().max(400).nullable().optional(),
  personal_summary: z.string().default(""),
  plan_key: z.string().regex(/^[A-Za-z0-9_-]{6,64}$/).optional().catch(undefined),
});
