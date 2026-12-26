/**
 * GENERATED, do not edit. Mirrored from src/lib/planConstants.ts.
 *
 * Run `npm run mirror` after changing the web copy.
 */
import { BUDGET_DEFAULT, BUDGET_MAX, BUDGET_STEP } from "./budget";
import type { AlcoholChoice, Audience, Crew, Diet, Formality, Occasion, PlanCuisine, PlanFocus, PlanInputs, NarrowFocus } from "./types";

/**
 * The questionnaire's vocabulary. Shared by both clients and the prompt, so a
 * vibe offered on screen is always one the model has been told about.
 */

export const VIBES = [
  "Romantic",
  "Calm",
  "Lively",
  "Fun",
  "Adventurous",
  "Chill",
  "Beach",
  "Dancing",
  "Club hopping",
  "Sporty",
  "Outdoorsy",
  "Picnic",
  "Artsy",
  "Foodie",
] as const;

/**
 * How many places, asked rather than inferred.
 *
 * Zero keeps the old behaviour and is deliberately first, so the default costs
 * nobody a decision. The ceiling is five because a sixth stop has never
 * survived a budget in this catalogue, and offering it would be offering
 * something we cannot build.
 */
export const STOP_OPTIONS: { label: string; stops: number }[] = [
  { label: "Up to you", stops: 0 },
  /*
   * One place is a real answer, and it used to be unsayable.
   *
   * The floor was two everywhere: this list, the inference, and the loop that
   * walks the count down until a plan fits. That was right while every pathway
   * was an evening out, and wrong the moment a business meeting existed --
   * nobody takes a client to a second venue, and an itinerary that moves them
   * on after an hour has misunderstood the entire occasion.
   */
  { label: "Just 1 place", stops: 1 },
  { label: "2 places", stops: 2 },
  { label: "3 places", stops: 3 },
  { label: "4 places", stops: 4 },
  { label: "5 places", stops: 5 },
];

export const DURATIONS: { label: string; hours: number }[] = [
  { label: "1h", hours: 1 },
  { label: "2h", hours: 2 },
  { label: "3h", hours: 3 },
  { label: "4h", hours: 4 },
  { label: "5h", hours: 5 },
  { label: "6h", hours: 6 },
  { label: "All evening", hours: 7 },
  { label: "All day", hours: 10 },
];

/**
 * What the outing is made of.
 *
 * Asked rather than inferred. A "lively" evening might mean a bar crawl or a
 * bowling alley, and guessing produced plans that were reasonable but not what
 * anyone had in mind. Ordered with the open answer first so the default costs
 * no thought.
 */
export const FOCUS_OPTIONS: { id: PlanFocus; title: string; sub: string }[] = [
  { id: "everything", title: "A bit of everything", sub: "We shape it around when you are going" },
  { id: "food", title: "Mostly eating", sub: "A meal, something sweet, coffee" },
  { id: "drinks", title: "Mostly drinks", sub: "Bars and lounges, nothing else" },
  { id: "activities", title: "Things to do", sub: "Something to play, see or make" },
];

/**
 * Local or continental.
 *
 * Accra eats two ways and the catalogue could not tell them apart: a chop bar
 * and a Mediterranean place are both type "restaurant", so wanting waakye and
 * wanting pasta produced the same shortlist and the difference came down to
 * luck. Only asked when the plan involves eating.
 *
 * Lives here rather than only in the app because this file is mirrored
 * verbatim into mobile, and the app had grown a question the web copy did not
 * know about. That made `npm run mirror`, which mobile/AGENTS.md tells you to
 * run, a command that deleted a constant the app imports and broke its build.
 * The mirror can hold what one client has and the other has not yet; it cannot
 * hold the reverse.
 */
export const CUISINE_OPTIONS: { id: PlanCuisine; title: string; sub: string }[] = [
  { id: "either", title: "No preference", sub: "Whichever suits the places we pick" },
  { id: "local", title: "Local", sub: "Ghanaian and West African, chop bars included" },
  { id: "continental", title: "Continental", sub: "Italian, Asian, grills, anything else" },
];

/**
 * Whether there should be alcohol.
 *
 * Only asked when the evening involves drinking at all. Answering it changes
 * what is ordered rather than where they go: a bar pours coffee too, and
 * striking every lounge off would cost somebody the evening over a preference
 * about one glass.
 */
/** What somebody does not eat, as the questionnaire offers it (Diet). */
export const DIET_OPTIONS: { id: Diet; label: string }[] = [
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "no_pork", label: "No pork" },
  { id: "no_beef", label: "No beef" },
  { id: "no_seafood", label: "No fish or seafood" },
];

export const ALCOHOL_OPTIONS: { id: AlcoholChoice; title: string; sub: string }[] = [
  { id: "either", title: "No preference", sub: "Order whatever suits the place" },
  { id: "none", title: "Nothing alcoholic", sub: "We order only drinks we can confirm are alcohol-free" },
];

/** How dressed-up it should be. */
export const FORMALITY_OPTIONS: { id: Formality; title: string; sub: string }[] = [
  { id: "either", title: "No preference", sub: "We will not factor it in" },
  { id: "casual", title: "Casual", sub: "Somewhere you can turn up as you are" },
  { id: "fancy", title: "Dressed up", sub: "Somewhere worth making an effort for" },
];

export const OCCASIONS: { id: Occasion; title: string; sub: string }[] = [
  { id: "first_date", title: "First date", sub: "Low pressure, easy exits, great talking spots" },
  { id: "anniversary", title: "Anniversary", sub: "Pull out the stops, this one matters" },
  { id: "date_night", title: "Just the two of you", sub: "No occasion needed, day or evening" },
  { id: "birthday", title: "Birthday", sub: "Make a fuss of someone" },
  { id: "graduation", title: "Graduation", sub: "Earned it, celebrate properly" },
  { id: "celebration", title: "Celebration", sub: "A promotion, a win, good news" },
  { id: "friend_outing", title: "Friends", sub: "Good food, good company, no candles" },
  { id: "solo_day", title: "Solo day", sub: "A day out on your own terms" },
  {
    id: "business_meeting",
    title: "Business meeting",
    sub: "One place, quiet enough to talk and stay a while",
  },
  { id: "family_day", title: "Family day", sub: "Something to do, and somewhere to eat after" },
];

export const OCCASION_IDS = OCCASIONS.map((o) => o.id);

/** The city a plan is in when nobody chose one. Every plan before cities existed. */
export const DEFAULT_CITY = "Accra";

/**
 * The cheapest line that counts as a spa visit.
 *
 * A spa's price list is not all treatments. Signature Spa's cheapest lines are
 * a GHS 30 French tip and a GHS 30 gel removal, and the planner walks toward
 * the cheap end of a list on a tight budget, so "a spa afternoon" would have
 * been booked as a nail removal. Resense lists a couples package at GHS 0,
 * which the planner would have read as free. Nothing below this is ordered at
 * a wellness venue, and the budget floor the questionnaire enforces is the
 * cheapest line at or above it.
 */
export const WELLNESS_TREATMENT_MIN_GHS = 100;

/**
 * The focuses a request narrows to, as a list: empty for "a bit of
 * everything", one or two otherwise. Everything that used to read the single
 * `focus` reads this, so a plan from an older app, which only ever sends one,
 * is handled exactly as before.
 */
export function focusesOf(inputs: Pick<PlanInputs, "focus" | "focuses">): NarrowFocus[] {
  if (inputs.focuses?.length) return [...new Set(inputs.focuses)].slice(0, 2);
  return inputs.focus === "everything" ? [] : [inputs.focus];
}

/** How far past the chosen areas a plan looks when nobody has said. */
export const DEFAULT_RADIUS_KM = 2;
/** How far "near me" reaches when nobody has said. */
export const DEFAULT_NEAR_KM = 5;
/**
 * How far past the chosen areas a plan reaches when they alone cannot fill
 * it: into the next neighbourhood or two, never across town. Not one of the
 * questionnaire's choices, so a request logged at this reach is one that had
 * to borrow from next door.
 */
export const REACH_FALLBACK_KM = 8;
/**
 * The same for a night round one film (PlanInputs.film, 26 Dec 2026), which
 * has to eat near that cinema. West Hills Mall has nowhere with a menu on
 * file within 8 km, and three good places in Dansoman, 9 and 10 km off:
 * without this every plan round a film there came back empty.
 */
export const FILM_REACH_KM = 12;
/** The reach choices the questionnaire offers under the areas. */
export const RADIUS_OPTIONS: { km: number; label: string }[] = [
  { km: 0, label: "Only these" },
  { km: 2, label: "+ 2 km" },
  { km: 5, label: "+ 5 km" },
];

/**
 * What kind of treatment the spa stop is for.
 *
 * "Spa" means a massage to most people who tick it, and the planner used to
 * order whatever sat mid-price on the venue's list. Signature Spa's list is
 * 83 lines of which 5 are massages and 41 are nails, waxing and lashes, so a
 * couple asking for a spa afternoon was booked a pedicure. The kind is now
 * asked, and a plan that never said -- every phone on an older build --
 * gets a massage, because that is what the word means.
 */
export type WellnessKind = "massage" | "facial" | "nails" | "any";

/**
 * A film in the evening, at Silverbird (scripts/scrape-silverbird.ts).
 *
 * A seat and snacks is costed at a flat GHS 130 a person, the figure the
 * owner set, and the stop says it is an estimate; the exact ticket price is
 * on Silverbird's app and website, which the stop's Book seats opens. The genres are the cinema's own, the ones that appear week
 * to week; Nollywood and Ghallywood are kept because people ask for them by
 * name. Asked only when "Catch a movie" is ticked; none chosen means any.
 */
export const MOVIE_PRICE_GHS = 130;
export const MOVIE_GENRES = [
  "Action",
  "Comedy",
  "Horror",
  "Thriller",
  "Romance",
  "Drama",
  "Animation",
  "Adventure",
  "Sci-fi",
  "Nollywood",
  "Ghallywood",
] as const;

export const WELLNESS_KINDS: { id: WellnessKind; label: string }[] = [
  { id: "massage", label: "Massage" },
  { id: "facial", label: "Facial" },
  { id: "nails", label: "Mani & pedi" },
  { id: "any", label: "Surprise me" },
];

export const DEFAULT_WELLNESS_KIND: WellnessKind = "massage";

/*
 * Read from the treatment's own name, which is all a price list gives. Kept
 * narrow on purpose: a line that matches nothing is simply not ordered for
 * that kind, and a spa with no line of the kind is not chosen for it. "Any"
 * matches everything, packages included.
 */
const TREATMENT_WORDS: Record<Exclude<WellnessKind, "any">, RegExp> = {
  massage: /massage|swedish|deep tissue|hot stone|reflexology|aromatherapy|shiatsu|lomi|bamboo/i,
  facial: /facial|dermaplan|peel|hydra|acne|microderm|oxygen/i,
  // Not bare "polish": Resense's "The Polish" is a GHS 1,210 body scrub.
  nails: /pedi|mani|nail|acrylic|gel polish|regular polish|powder (set|refill)|builder gel|hands?\s*(&|and)\s*feet/i,
};

/**
 * The treatments a spa stop books, one of each.
 *
 * Several can be chosen: somebody treating themselves often wants the massage
 * and the nails. Empty means "surprise me", any single treatment. A plan from
 * an older app sends at most one kind, and one that never said gets a massage.
 */
export function wellnessKindsOf(
  inputs: Pick<PlanInputs, "wellnessKind" | "wellnessKinds">
): Exclude<WellnessKind, "any">[] {
  if (inputs.wellnessKinds) {
    return [...new Set(inputs.wellnessKinds)];
  }
  const one = inputs.wellnessKind ?? DEFAULT_WELLNESS_KIND;
  return one === "any" ? [] : [one];
}

export function treatmentMatches(kind: WellnessKind | undefined, name: string): boolean {
  const k = kind ?? DEFAULT_WELLNESS_KIND;
  return k === "any" || TREATMENT_WORDS[k].test(name);
}

/**
 * Whether a plan may include a spa at all.
 *
 * One or two people. A spa booked for a group is a group booking, which is a
 * phone call and a deposit rather than a plan, and a family day includes
 * children. A business meeting is a meeting.
 */
export function wellnessAllowed(inputs: Pick<PlanInputs, "partySize" | "occasion">): boolean {
  if (inputs.partySize > 2) return false;
  return inputs.occasion !== "family_day" && inputs.occasion !== "business_meeting";
}

/** Party presets. Anything larger is typed in. */
export const PARTY_SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12] as const;

/** Typical length, for the home screen's progress ring. */
export const TOTAL_STEPS = 9;

export const START_TIME_MIN_HOUR = 6;
export const START_TIME_MAX_HOUR = 23;

/** Every half hour from 06:00 to 23:30, the wheel picker's source list. */
export function startTimeOptions(): string[] {
  const out: string[] = [];
  for (let h = START_TIME_MIN_HOUR; h <= START_TIME_MAX_HOUR; h++) {
    out.push(`${String(h).padStart(2, "0")}:00`);
    out.push(`${String(h).padStart(2, "0")}:30`);
  }
  return out;
}

/** Next Saturday. */
export function defaultDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

/*
 * Where the budget starts, by occasion (owner, 27 Oct 2026). Everybody started
 * at GHS 800 and most people keep what they start with, so a first date and an
 * anniversary began where a casual dinner does. Now they start high enough to
 * reach the special places, a date night where the easy ones are, and a group
 * by the head. Moving the budget, or changing the occasion or the party after
 * moving it, leaves their own figure alone (plan/new.tsx).
 */
const BUDGET_START: Partial<Record<Occasion, { total?: number; each?: number }>> = {
  first_date: { total: 1500 },
  anniversary: { total: 1500 },
  date_night: { total: 800 },
  birthday: { each: 400 },
  graduation: { each: 400 },
  celebration: { each: 400 },
  friend_outing: { each: 400 },
  solo_day: { total: 400 },
  family_day: { each: 250 },
  business_meeting: { each: 150 },
};

/**
 * The least a head to start a night round one film at (PlanInputs.film): the
 * seats and snacks are MOVIE_PRICE_GHS of it, and the rest is a proper meal
 * and the rides. Without it a family of four started at GHS 1,000, more than
 * half of which was the cinema, and no dinner fitted beside it.
 */
const FILM_START_EACH = 300;

export function defaultBudgetFor(occasion: Occasion, partySize: number, film = false): number {
  const start = BUDGET_START[occasion];
  if (!start) return BUDGET_DEFAULT;
  const usual = start.total ?? (start.each ?? 0) * Math.max(1, partySize);
  const ghs = film ? Math.max(usual, FILM_START_EACH * Math.max(1, partySize)) : usual;
  return Math.min(BUDGET_MAX, Math.max(BUDGET_STEP, Math.round(ghs / BUDGET_STEP) * BUDGET_STEP));
}

export function defaultInputs(): PlanInputs {
  return {
    areaIds: [],
    areaNames: [],
    city: DEFAULT_CITY,
    surpriseMe: false,
    partySize: 2,
    companions: [],
    budget: defaultBudgetFor("date_night", 2),
    date: defaultDate(),
    startTime: "17:30",
    hours: 4,
    vibes: [],
    focus: "everything",
  cuisine: "either",
    formality: "either",
    occasion: "date_night",
    occasionDetail: {},
    partner: { name: "", gender: "unspecified", food: "", place: "", interests: "", avoid: "" },
    // Offered and off: places with no menu come only when asked for (PlanInputs.estimates).
    estimates: false,
  };
}

export function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The reassurance line under the vibe picker. */
export function vibeBlurb(vibes: string[]): string {
  const flavour: Record<string, string> = {
    romantic: "warm light and room to talk",
    calm: "quiet corners",
    lively: "energy and a bit of noise",
    fun: "games and easy laughs",
    adventurous: "something nobody has tried",
    chill: "zero pressure, easy pace",
    beach: "sand, water and open air",
    dancing: "a floor worth staying on",
    "club hopping": "more than one room in one night",
    sporty: "something physical",
    outdoorsy: "green space and fresh air",
    picnic: "a blanket, a basket, somewhere to spread out",
    artsy: "something to make or look at",
    foodie: "the food is the point",
  };
  const bits = vibes.map((v) => flavour[v]).filter(Boolean).slice(0, 2);
  if (!bits.length) return "";
  return `${cap(vibes.join(" + "))}, think ${bits.join(", ")}.`;
}

/** "2 people", "just you", "6 of you". */
export function partyLabel(size: number): string {
  if (size <= 1) return "just you";
  if (size === 2) return "the two of you";
  return `all ${size} of you`;
}

/* ── occasion pathways ────────────────────────────────────────────────── */

export type StepId =
  | "occasion"
  | "party"
  | "extra"
  | "details"
  | "vibe"
  | "shape"
  | "area"
  | "budget"
  | "when"
  | "timing"
  | "stops";

export interface OccasionExtra {
  /** The screen's question. */
  title: string;
  subtitle: string;
  fields: {
    key: string;
    label: string;
    placeholder: string;
    multiline?: boolean;
    /**
     * Offered as a row of options instead of a box to type in.
     *
     * Added for the kind of place a meeting should be held in, which is a
     * question with three real answers and no fourth. Typing "cafe" into a
     * free field would leave the planner matching a string, and matching a
     * string is how "coffee shop" became no answer at all. The first option
     * is the default and is chosen for anybody who does not touch it.
     */
    choices?: { value: string; label: string; sub?: string }[];
  }[];
}

/**
 * The question that only makes sense for one occasion.
 *
 * This is what makes a pathway a pathway rather than a relabelled form: a
 * birthday plan that never asks whose birthday it is has nothing specific to
 * design around, and the model ends up writing something generically pleasant.
 *
 * Occasions with nothing worth asking are absent, and simply have no extra step.
 */
export const OCCASION_EXTRA: Partial<Record<Occasion, OccasionExtra>> = {
  first_date: {
    title: "How did you two meet?",
    subtitle: "A sentence is plenty. It gives us something to build a first evening around.",
    fields: [
      {
        key: "how_met",
        label: "How you met (optional)",
        placeholder: "a friend's party, matched online, work…",
      },
    ],
  },
  anniversary: {
    title: "How long has it been?",
    subtitle: "And anything the two of you always come back to.",
    fields: [
      { key: "years", label: "Years together (optional)", placeholder: "e.g. 3" },
      {
        key: "tradition",
        label: "Something you always do (optional)",
        placeholder: "the place you had your first date…",
      },
    ],
  },
  birthday: {
    title: "Whose birthday is it?",
    subtitle: "We will make sure the day is pointed at them.",
    fields: [
      { key: "celebrant", label: "Their name", placeholder: "e.g. Ama" },
      { key: "age", label: "Turning (optional)", placeholder: "e.g. 30" },
    ],
  },
  graduation: {
    title: "What did they finish?",
    subtitle: "Worth marking properly.",
    fields: [
      { key: "celebrant", label: "Who is graduating", placeholder: "e.g. Kofi, or you" },
      { key: "programme", label: "What they studied (optional)", placeholder: "e.g. Law at Legon" },
    ],
  },
  celebration: {
    title: "What are we celebrating?",
    subtitle: "The more specific, the better the evening.",
    fields: [
      {
        key: "reason",
        label: "The good news",
        placeholder: "a promotion, a new job, closing on a house…",
      },
    ],
  },
  solo_day: {
    title: "What do you need today?",
    subtitle: "A day to yourself can go a few different ways.",
    fields: [
      {
        key: "intent",
        label: "What you are after",
        placeholder: "somewhere quiet to read, try something new, treat myself…",
      },
    ],
  },
  business_meeting: {
    title: "Where should this happen?",
    subtitle: "One place, and we will find the version of it that lets you talk.",
    fields: [
      {
        key: "setting",
        label: "Kind of place",
        placeholder: "",
        choices: [
          { value: "cafe", label: "A cafe", sub: "Coffee, daylight, easy to leave" },
          { value: "lounge", label: "A lounge", sub: "Softer, later, a drink in hand" },
          { value: "restaurant", label: "Over a meal", sub: "When an hour is not enough" },
        ],
      },
      {
        key: "purpose",
        label: "What it is about (optional)",
        placeholder: "a pitch, a catch-up, signing something…",
      },
    ],
  },
  family_day: {
    title: "Who is coming?",
    subtitle: "Ages help more than anything else here.",
    fields: [
      {
        /*
         * Asked because the catalogue cannot answer it.
         *
         * Not one venue records whether it suits children -- there is no
         * field for it and no tag in use. So rather than infer from a name
         * and be confidently wrong about a place with a bar and no high
         * chairs, the ages are asked and passed to whoever writes the plan.
         */
        key: "ages",
        label: "Ages of the children",
        placeholder: "e.g. 4 and 9, or teenagers",
      },
      {
        // Logistics only: the beach or a garden is asked on the feel step.
        key: "must",
        label: "Anything to plan around (optional)",
        placeholder: "back by six, a buggy, a nap after lunch…",
      },
    ],
  },
};

/**
 * The steps for one pathway, in order.
 *
 * Arriving from an occasion card means that question is already answered, so
 * asking it again is a step nobody should have to tap through.
 */
/**
 * The order the questions are asked in.
 *
 * Rearranged after a walkthrough, and the reasoning is worth keeping.
 *
 * Who it is for now sits beside how many are coming, rather than eight screens
 * later: those two questions are about the same thing and reading one of them
 * at the very end felt like an afterthought bolted on.
 *
 * The character of the outing comes before its particulars. Being asked to
 * settle the dress code and whether it is a food night before anybody has
 * asked what it should feel like is backwards, and it also let somebody pick
 * "dressed up, mostly eating" and then choose "club hopping" three screens
 * later with nothing reconciling the two.
 *
 * Vibe also comes before the date, which matters more than it looks: picnic,
 * artsy and beach are daytime answers, and knowing them before the clock is
 * set is what lets the start time default sensibly instead of offering nine at
 * night for a picnic.
 *
 * The date is its own screen. It shared one with the start time, the duration
 * and the number of places, and four wheels on one screen meant the bottom
 * three were squeezed into a strip too short to scroll properly.
 */
/** The start time a fresh plan carries until somebody chooses one. */
export const DEFAULT_START_TIME = "17:30";

/**
 * Vibes that only make sense in daylight, and the hour to offer instead.
 *
 * A picnic at half five in the evening is most of an hour of light, and a
 * beach or a gallery even less. Asking for the vibe before the clock is what
 * makes this possible at all: by the time the time question is reached we know
 * what kind of day it is meant to be.
 *
 * Only ever applied to an untouched default. Somebody who has already set a
 * time has answered the question, and moving it afterwards would be the app
 * overruling them.
 */
const DAYTIME_VIBES = ["picnic", "beach", "outdoorsy", "artsy", "sporty"];
export const DAYTIME_START = "11:00";

export function wantsDaylight(vibes: string[]): boolean {
  return vibes.some((v) => DAYTIME_VIBES.includes(v.toLowerCase()));
}

/* ── what each pathway asks ────────────────────────────────────────────── */

/*
 * The feel of the outing, offered only where it fits the occasion.
 *
 * Every pathway used to be offered all fourteen vibes, so a business meeting
 * could be made "romantic" and a family day "club hopping": answers that are
 * either nonsense or quietly harmful, because the planner obeys them. Romantic
 * belongs to the occasions that are two people, and to a birthday or a
 * celebration only when it is two of you.
 */
const PAIR_VIBES = ["Romantic", "Calm", "Lively", "Fun", "Adventurous", "Chill", "Beach", "Scenic", "Dancing", "Outdoorsy", "Picnic", "Artsy", "Foodie"];
const PARTY_VIBES = ["Lively", "Fun", "Adventurous", "Chill", "Beach", "Dancing", "Club hopping", "Sporty", "Outdoorsy", "Artsy", "Foodie", "Calm"];
const VIBES_BY_OCCASION: Record<Occasion, string[]> = {
  first_date: ["Romantic", "Calm", "Fun", "Chill", "Adventurous", "Beach", "Scenic", "Outdoorsy", "Picnic", "Artsy", "Foodie"],
  date_night: PAIR_VIBES,
  anniversary: ["Romantic", "Calm", "Chill", "Lively", "Beach", "Scenic", "Dancing", "Outdoorsy", "Picnic", "Artsy", "Foodie"],
  birthday: PARTY_VIBES,
  graduation: PARTY_VIBES,
  celebration: PARTY_VIBES,
  friend_outing: [...PARTY_VIBES, "Picnic"],
  solo_day: ["Calm", "Chill", "Fun", "Adventurous", "Beach", "Scenic", "Sporty", "Outdoorsy", "Artsy", "Foodie"],
  family_day: ["Fun", "Calm", "Adventurous", "Beach", "Sporty", "Outdoorsy", "Picnic", "Artsy", "Foodie"],
  // The meeting's own question has already said what kind of place it is.
  business_meeting: [],
};

export function vibesFor(occasion: Occasion, partySize: number): string[] {
  const base = VIBES_BY_OCCASION[occasion] ?? [...VIBES];
  const asCouple = partySize === 2 && ["birthday", "graduation", "celebration"].includes(occasion);
  return asCouple ? ["Romantic", ...base] : base;
}

/*
 * The setting, asked once, beside the feel. "Beachside", "Lively spots" and
 * "Quiet and calm" were also vibes, so the same thing was asked twice on two
 * screens; only the settings no vibe says are kept.
 */
export const PLACE_SETTINGS = ["Rooftops", "Gardens", "Cosy corners", "Sea views", "Outdoor seating", "Air-conditioned", "Live music"];

/*
 * The questions about the person, by pathway. "Food they love" is gone: the
 * cuisine chips ask it and actually steer the plan. Art, sport and food are
 * gone from interests, because Artsy, Sporty and Foodie are vibes. A meeting
 * has no "them" to describe, and a family day only needs what to avoid.
 */
export type AboutQuestion = "interests" | "avoid";
// Each one the planner can act on (planner.ts, INTEREST_MATCH): photos, karaoke and nature added 28 Oct 2026.
export const INTEREST_OPTIONS = ["Music", "Films", "Games", "Books", "Fashion", "Photos", "Karaoke", "Nature"];
export function aboutQuestionsFor(occasion: Occasion): AboutQuestion[] {
  if (occasion === "business_meeting") return [];
  if (occasion === "family_day") return ["avoid"];
  return ["interests", "avoid"];
}

/** "What is the outing made of", which a meeting's own question has answered. */
export function asksFocus(occasion: Occasion): boolean {
  return occasion !== "business_meeting";
}

/** Dress code means something for an evening out, not for a day with children or on your own. */
export function asksDressCode(occasion: Occasion): boolean {
  return occasion !== "family_day" && occasion !== "solo_day";
}

/**
 * Drop answers to questions this pathway does not ask.
 *
 * A draft that began as a date night and became a meeting still carried
 * "romantic", and the planner obeys what it is given. So before a plan is
 * made, anything the current pathway never showed is put back to its
 * default.
 */
export function tidyForPathway(inputs: PlanInputs): PlanInputs {
  const offered = new Set(vibesFor(inputs.occasion, inputs.partySize).map((v) => v.toLowerCase()));
  const about = aboutQuestionsFor(inputs.occasion);
  const place = inputs.partner.place
    .split(",")
    .map((p) => p.trim())
    .filter((p) => PLACE_SETTINGS.includes(p))
    .join(", ");
  return {
    ...inputs,
    vibes: inputs.vibes.filter((v) => offered.has(v.toLowerCase())),
    ...(asksFocus(inputs.occasion) ? {} : { focus: "everything" as const, focuses: [] }),
    ...(asksDressCode(inputs.occasion) ? {} : { formality: "either" as const }),
    partner: {
      ...inputs.partner,
      food: "",
      place: offered.size ? place : "",
      interests: about.includes("interests") ? inputs.partner.interests : "",
      avoid: about.includes("avoid") ? inputs.partner.avoid : "",
    },
  };
}

/**
 * Whether a step can be skipped without the plan losing anything it needs.
 *
 * Who it is for, how it should feel, what it is made of and how many
 * places: each has a default the planner uses well. A business meeting's own
 * question is the exception, because it chooses the kind of place outright.
 */
export function isOptionalStep(id: StepId, occasion: Occasion): boolean {
  if (id === "extra") return occasion !== "business_meeting";
  return id === "details" || id === "vibe" || id === "shape" || id === "stops";
}

export function stepsFor(occasion: Occasion, occasionPreset: boolean): StepId[] {
  /*
   * Only the questions this pathway needs. A meeting has no feel to pick, no
   * person to describe and one place already, so it goes from its own
   * question straight to the practical ones.
   */
  const ask = (id: StepId) =>
    !(
      (id === "occasion" && occasionPreset) ||
      (id === "party" && PARTY_RULES[occasion]?.fixed === 1) ||
      (id === "extra" && !OCCASION_EXTRA[occasion]) ||
      (id === "details" && !aboutQuestionsFor(occasion).length) ||
      (id === "vibe" && !vibesFor(occasion, 2).length) ||
      (id === "stops" && occasion === "business_meeting")
    );
  /*
   * What the plan needs first, then everything that only makes it better.
   *
   * The personal questions used to come before where, the budget and the
   * day, so people answered five questions they could have skipped before
   * reaching the three that mattered, and complained there were too many,
   * reading every one as compulsory. Now the essentials come first, and from
   * the first optional question on, the plan can be built at once (see
   * isOptionalStep and the plan screen's "Build my plan now").
   *
   * "How many places" stays last of all: it decides the shape of the
   * evening, so it is its own screen rather than the third question on the
   * timing step, where people scrolled past it.
   */
  const order: StepId[] = ["occasion", "party", "extra", "area", "budget", "when", "timing", "details", "vibe", "shape", "stops"];
  const wanted = order.filter(ask);
  return [...wanted.filter((id) => !isOptionalStep(id, occasion)), ...wanted.filter((id) => isOptionalStep(id, occasion))];
}

/* ── party rules ──────────────────────────────────────────────────────── */

export interface PartyRule {
  min: number;
  max: number;
  /** Set when the size is not a choice at all. */
  fixed?: number;
  note?: string;
}

/**
 * How many people an occasion can be for.
 *
 * Some occasions simply are a number, a solo day is one person and a date
 * night is two, and offering a wheel there invites an answer that makes the
 * rest of the plan incoherent. Where the size is genuinely open, only the
 * floor is set.
 */
export const PARTY_RULES: Record<Occasion, PartyRule> = {
  solo_day: { min: 1, max: 1, fixed: 1, note: "A solo day is just you." },
  first_date: { min: 2, max: 2, fixed: 2, note: "A first date is the two of you." },
  date_night: { min: 2, max: 2, fixed: 2, note: "A date night is the two of you." },
  anniversary: { min: 2, max: 2, fixed: 2, note: "An anniversary is the two of you." },
  // From two (owner, 13 Nov 2026): two friends picking "Just the two of you" got a page made for a couple.
  friend_outing: { min: 2, max: 20 },
  birthday: { min: 1, max: 20 },
  graduation: { min: 1, max: 20 },
  celebration: { min: 1, max: 20 },
  /*
   * Both of these are asked, and neither is fixed.
   *
   * A meeting starts at two because a meeting with yourself is a solo day, and
   * stops at eight because past that nobody is booking a table by tapping a
   * phone. A family is at least two and realistically not twenty, and the
   * number matters more here than anywhere else: it is the difference between
   * a table and a table nobody has.
   */
  business_meeting: { min: 2, max: 8, note: "A meeting starts at two." },
  family_day: { min: 2, max: 12, note: "Everyone coming, children included." },
};

/**
 * How many places a pathway starts out assuming.
 *
 * Zero means "up to you", which lets the planner read the shape off the clock
 * and the vibe, and is right for every occasion that is an evening out. A
 * business meeting is the exception: inferring three stops from four hours
 * would walk a client from a cafe to a bar to somewhere else, which is not a
 * meeting, it is a night out with a colleague.
 */
export function defaultStopsFor(occasion: Occasion): number {
  return occasion === "business_meeting" ? 1 : 0;
}

/** Party sizes offered for an occasion. Empty when the size is fixed. */
export function partySizeOptions(occasion: Occasion): number[] {
  const rule = PARTY_RULES[occasion];
  if (rule.fixed) return [];
  return PARTY_SIZES.filter((n) => n >= rule.min && n <= rule.max);
}

/**
 * Force a party size to be legal for its occasion.
 *
 * Called whenever the occasion changes, because someone who picked six for a
 * birthday and then switched to a date night must not be left carrying six
 * into a plan for two.
 */
export function clampParty(occasion: Occasion, size: number): number {
  const rule = PARTY_RULES[occasion];
  if (rule.fixed) return rule.fixed;
  return Math.min(rule.max, Math.max(rule.min, size));
}

/* ── occasion themes ──────────────────────────────────────────────────── */

export interface OccasionTheme {
  /** Carries buttons, selected states and the mascot's circle. */
  accent: string;
  /** Lifted for dark surfaces, where the light-mode tone is too low-contrast. */
  accentDark: string;
  /** Page tint. Barely there, the itinerary is still mostly white. */
  page: string;
  pageDark: string;
}

/**
 * A palette per occasion, applied while planning and kept on the finished
 * plan, including the shared card, so a link someone opens looks like the
 * occasion it was made for.
 *
 * Every accent here clears 4.5:1 against white, because white type sits on it
 * on every primary button. The page tints are deliberately close to neutral:
 * the theme should be felt rather than noticed, and a saturated page would
 * fight the venue photography that is the actual content.
 */
export const OCCASION_THEME: Record<Occasion, OccasionTheme> = {
  // Lovey-dovey: deep rose on the faintest blush.
  date_night: { accent: "#B31D50", accentDark: "#F58AAC", page: "#FDF5F7", pageDark: "#140A0D" },
  first_date: { accent: "#A63A5C", accentDark: "#F193AC", page: "#FDF6F8", pageDark: "#130B0E" },
  anniversary: { accent: "#9C3B44", accentDark: "#F0949A", page: "#FDF6F5", pageDark: "#140B0B" },
  // Cakey: warm caramel on cream, with the icing pink kept for the mascot.
  birthday: { accent: "#9A5B12", accentDark: "#EFB35F", page: "#FFF9EE", pageDark: "#140F06" },
  // Ceremonial: the house teal, dressed up.
  graduation: { accent: "#0F766E", accentDark: "#4FBFB2", page: "#F4F9F8", pageDark: "#07100F" },
  // Plum, for a toast.
  celebration: { accent: "#6D3F85", accentDark: "#C79BDA", page: "#FAF6FC", pageDark: "#0F0A12" },
  // Sage, easy and unfussy.
  friend_outing: { accent: "#376B4A", accentDark: "#8CC79D", page: "#F4FAF6", pageDark: "#08120B" },
  // Slate, quiet and self-contained.
  solo_day: { accent: "#3D5A73", accentDark: "#9CBBD6", page: "#F5F8FA", pageDark: "#080D12" },
  // Navy, the only one that is not trying to be warm. It is not a night out.
  business_meeting: {
    accent: "#2C3E50",
    accentDark: "#93B4CF",
    page: "#F6F8FA",
    pageDark: "#080C10",
  },
  // Sun on sand, which is where most of these end up.
  family_day: { accent: "#A15C0E", accentDark: "#F0B860", page: "#FFF9F0", pageDark: "#140E06" },
};

/**
 * The glyphs scattered behind a shared card.
 *
 * The card was the same dark teal for every occasion, with only the accent
 * colour changing, so a birthday arrived looking exactly like a Tuesday date
 * night. The theme above already knows a birthday is warm caramel on cream;
 * the card simply was not asking.
 *
 * Kept faint and irregular on purpose. This is a watermark, not wrapping
 * paper: at full strength a tiled cake reads as a party-supplies advert and
 * makes the plan underneath harder to read, which is the opposite of the job.
 */
export const OCCASION_GLYPHS: Record<Occasion, string[]> = {
  birthday: ["🎂", "🕯", "🎈"],
  celebration: ["🥂", "✦", "🎉"],
  graduation: ["🎓", "✦", "📜"],
  anniversary: ["♥", "✦", "♥"],
  date_night: ["♥", "✦", "♥"],
  first_date: ["✦", "♥", "✦"],
  friend_outing: ["✦", "☻", "✦"],
  solo_day: ["✦", "☾", "✦"],
  // No hearts and no confetti. This one is work.
  business_meeting: ["✦", "◦", "✦"],
  family_day: ["☀", "✦", "☻"],
};

/**
 * A tiling backdrop for one occasion, as a CSS background-image value.
 *
 * Built as an inline SVG rather than an image file so it carries the
 * occasion's own accent colour and needs no network request on a card that is
 * usually opened once, on mobile data, by someone who was sent a link.
 */
export function occasionBackdrop(occasion: Occasion): string {
  const glyphs = OCCASION_GLYPHS[occasion] ?? OCCASION_GLYPHS.date_night;
  const [a, b, c] = glyphs;

  // Three glyphs at odd positions and angles, so the repeat does not read as a
  // grid. 180px keeps the motif clearly readable as a cake at arm's length.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
    <g fill="#ffffff" fill-opacity="0.07" font-size="30" font-family="system-ui,'Apple Color Emoji','Segoe UI Emoji',sans-serif">
      <text x="18" y="46" transform="rotate(-12 18 46)">${a}</text>
      <text x="104" y="96" transform="rotate(9 104 96)">${b}</text>
      <text x="40" y="150" transform="rotate(-5 40 150)">${c}</text>
    </g>
  </svg>`;

  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, " "))}")`;
}

/* ── who can come ─────────────────────────────────────────────────────── */

/**
 * Whether a night is open to this plan's group.
 *
 * Mixed is the default and opens only nights for everyone: a ladies-only
 * brunch must never be the answer to a plan that did not say it was all
 * ladies, because the group finds out at the door.
 */
export function audienceAllows(audience: Audience | null | undefined, crew: Crew | null | undefined): boolean {
  if (!audience || audience === "everyone") return true;
  if (audience === "women") return crew === "ladies";
  return crew === "guys";
}

/** How a night that is not for everyone says so. */
export const AUDIENCE_BADGE: Record<Audience, string | null> = {
  everyone: null,
  women: "Ladies only",
  men: "Men only",
};

/** The question on the "how many" step, worded for one person or several. */
export function crewChoices(solo: boolean): { value: Crew; label: string }[] {
  return solo
    ? [
        { value: "mixed", label: "Rather not say" },
        { value: "ladies", label: "I'm a lady" },
        { value: "guys", label: "I'm a guy" },
      ]
    : [
        { value: "mixed", label: "Mixed" },
        { value: "ladies", label: "All ladies" },
        { value: "guys", label: "All guys" },
      ];
}
