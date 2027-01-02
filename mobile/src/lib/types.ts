/**
 * GENERATED, do not edit. Mirrored from src/lib/types.ts.
 *
 * Run `npm run mirror` after changing the web copy.
 */
/* Shared domain types for Duro. */

/**
 * "wellness" is a spa, a massage, a facial. Its own type rather than an
 * activity because nothing else in the catalogue could tell a deep-tissue
 * massage from a game of bowling, and a family day or a group of eight
 * friends could be sent to either. A wellness venue is only ever planned when
 * somebody asks for it.
 */
/**
 * "stay" is a place to sleep (0099), held for Trips: entered in the admin now,
 * never planned as an outing stop, and hidden from the app and the website
 * until Trips is built.
 */
export type VenueType = "restaurant" | "activity" | "lounge" | "outdoor" | "cafe" | "dessert" | "wellness" | "stay";
export type PriceBand = "budget" | "mid" | "premium";
/**
 * "activity" is a line on a price list rather than a course: a go-kart, a game
 * of bowling, twelve minutes of laser tag. Kept apart from "other", which the
 * planner already uses for a flat entry fee.
 */
export type MenuCategory = "starter" | "main" | "dessert" | "drink" | "activity" | "other";

export interface Area {
  id: string;
  name: string;
  city: string;
  /** The area's middle, from its located venues (/api/areas, 2 Nov 2026). Absent with none located. */
  lat?: number;
  lng?: number;
  /** How many places a plan could use there (/api/areas, 1 Jan 2027), for listing the busy ones first. */
  places?: number;
}

export type NoiseLevel = "quiet" | "conversational" | "buzzy" | "loud";

/** One venue's study (venue_insights, 0088). */
export interface VenueInsight {
  noise: NoiseLevel | null;
  /** 0 to 10 per occasion key. */
  occasion_fit: Partial<Record<string, number>>;
  signature_dishes: string[];
  features: string[];
  confidence: "low" | "medium" | "high";
}

export interface Venue {
  id: string;
  name: string;
  type: VenueType;
  area_id: string;
  /** How it feels in the evening. See day_energy for the day. */
  vibe_tags: string[];
  /** 0082. Its energy before 18:00 when that differs from the evening's; null means the same all day. */
  day_energy?: "calm" | "chill" | "lively" | null;
  dress_code: string | null;
  price_band: PriceBand;
  avg_cost_per_person_ghs: number;
  description: string;
  best_for: string[];
  reservation_required: boolean;
  instagram_handle: string | null;
  phone: string | null;
  /**
   * The number that takes bookings by message, where they take them that way.
   *
   * Null means ring them instead, and is the common case: most Ghanaian
   * mobiles are not WhatsApp business accounts, and a booking sent to one
   * that is not fails without telling anybody.
   */
  whatsapp_phone?: string | null;
  /**
   * Where they take bookings online. Outranks both numbers on Reserve,
   * because a venue running a booking system needs the booking in it.
   */
  booking_url?: string | null;
  google_maps_url: string | null;
  image_url: string | null;
  /**
   * Further pictures, in the order they should be shown. The hero above is not
   * repeated here. Optional, because a build running against a database
   * without migration 0036 simply has no such column.
   */
  gallery_urls?: string[] | null;
  is_active: boolean;
  /**
   * Entry genuinely costs nothing, a park, a beach, a free gallery.
   *
   * Distinct from "we do not know what it costs": an unpriced venue is
   * withheld from plans rather than shown as free, so only this flag lets a
   * stop legitimately total zero.
   */
  is_free: boolean;
  /**
   * How many people the venue works for. A padel court is 2-4; one person
   * cannot use it at all, and the planner has to know that before offering it.
   */
  min_party_size: number;
  max_party_size: number | null;
  /**
   * How the venue charges. A court or a lane is priced per hour however many
   * people turn up, so the bill is split rather than multiplied.
   */
  pricing_mode: "per_person" | "per_group" | "per_hour" | "per_hour_per_person";
  unit_price_ghs: number | null;
  /**
   * The least one person can spend and actually do anything here.
   *
   * Bliss sells arcade play only as a GHS 100 bag of ten tokens, so the median
   * of its GHS 10 to 50 games is a figure nobody can pay at the counter.
   */
  minimum_spend_ghs?: number | null;
  /**
   * What the venue adds to the bill, in percent: a service charge, and tax
   * when its menu prices leave it out. Null is "nobody recorded one" and adds
   * nothing. Absent before migration 0068.
   */
  service_charge_pct?: number | null;
  tax_added_pct?: number | null;
  /** What the menu says about charges, in its own words. */
  charges_note?: string | null;
  /**
   * Usual entry per person, in GHS. Null is "nobody recorded it", which is
   * not free; 0 is free entry. Not is_free, which says the whole visit costs
   * nothing. A weekly night's cover overrides it. Absent before 0075.
   */
  entry_fee_ghs?: number | null;
  /** 0106. What a non-Ghanaian adult pays; null when only the Ghanaian price is known. */
  entry_fee_visitor_ghs?: number | null;
  /**
   * local, continental, or both. Null means nobody has recorded it, which is
   * deliberately not the same as both and is never read as either.
   */
  cuisine?: "local" | "continental" | "both" | null;
  /**
   * The specific kitchen: italian, korean, jamaican.
   *
   * Separate from cuisine, which stays coarse because that is the distinction
   * the planner needs. Empty means nobody has recorded one, never that the
   * food is from nowhere.
   */
  cuisines?: string[] | null;
  /**
   * This branch is priced from another venue's menu.
   *
   * The Honeysuckle has five locations and one menu, held once on the Osu row.
   * Null means the venue owns its own. One level only, enforced by a trigger,
   * so nothing has to walk a chain.
   */
  menu_shared_from?: string | null;
  /**
   * Google's opening periods, verbatim. Null means the hours are not known,
   * which is deliberately not the same as closed and is never read as either.
   */
  opening_periods?: unknown;
  opening_hours_text?: string[] | null;
  hours_synced_at?: string | null;
  /**
   * 1 to 5 on how the place looks. Null means nobody has judged it, which is
   * deliberately not the same as average.
   */
  aesthetics: number | null;
  /**
   * What Gemini learned from the venue's photos, menu and listing
   * (venue_insights, 0088; scripts/study-venues.ts). Absent until studied,
   * and then read by the planner's scoring (insights.ts).
   */
  insights?: VenueInsight | null;
  /**
   * Points from how often people keep this venue once a plan shows it
   * (venue_pull, 0091; pull.ts), -2 to +2.75. Absent before 0091 or before
   * the first nightly run, and then it changes nothing.
   */
  pull?: number | null;
  /**
   * This person's own lean towards it (taste.ts), -1.5 to +1.5, and the dish
   * words they favour, for choosing what a stop orders. Set per request on the
   * server only.
   */
  taste?: number | null;
  tasteWords?: Record<string, number>;
  /**
   * What a head probably costs here, for a place with no menu in a plan that
   * asked for such places (PlanInputs.estimates; budget.ts, estimateFor).
   * Set per request on the server only; absent everywhere else.
   */
  estimate?: {
    low: number;
    high: number;
    /** In an area they named with few priced places: no penalty for being a guess (matching.ts). */
    needed?: boolean;
  };
  /**
   * Where the price came from. An estimate is shown as a range rather than a
   * figure, because presenting a guess to the cedi is the same lie as an
   * invented price, only better dressed.
   */
  price_source: "menu" | "estimated" | "unknown";
  /** Half-width of an estimate, as a fraction. Ignored for menu prices. */
  price_spread: number;
  /**
   * Whether somebody rang and asked. Null until they did.
   *
   * The only dietary claim in this schema with a human behind it, which is the
   * only reason it is allowed to be a boolean. Never inferred from a menu.
   */
  has_vegetarian_options?: boolean | null;
  dietary_checked_at?: string | null;
  dietary_source?: string | null;
  /** Google Places link, the join key, and how closures get noticed. */
  google_place_id: string | null;
  business_status: string | null;
  price_level: string | null;
  lat: number | null;
  lng: number | null;
  areas?: { name: string } | null;
}

export interface MenuItem {
  id: string;
  venue_id: string;
  name: string;
  category: MenuCategory;
  price_ghs: number;
  notes: string | null;
  /**
   * True, false, or null for unknown, and null is emphatically not safe.
   *
   * A plan for somebody who does not drink orders only from rows recorded
   * false. Corona and Ciroc both read as null, because a name-based rule
   * misses real drinks, and a miss in the other direction is the one that
   * matters.
   */
  is_alcoholic?: boolean | null;
  /** What the menu says about the dish, quoted. Never our own claim. */
  dietary_note?: string | null;
  updated_at?: string;
  /**
   * How many people one purchase covers. A plate of food is 1; a foosball
   * table sold as a table with two people at it is 2. Getting this wrong on an
   * arcade price list bills a couple twice for the same game.
   */
  covers_people?: number;
  /** Fewest the venue will run it for. Cypher Zone laser tag is 6. */
  min_players?: number | null;
  max_players?: number | null;
  duration_minutes?: number | null;
  min_age?: number | null;
  requires_gear?: string | null;
  /**
   * When this price is on sale, in minutes from midnight. Aura's padel court
   * is GHS 300 before 16:00 and GHS 600 after it, and quoting the wrong one
   * is off by half in whichever direction. Null means all day.
   */
  available_from_minute?: number | null;
  available_to_minute?: number | null;
  /**
   * The days this price is on sale, 0 = Sunday. Null means every day. The
   * same item can appear once per set of days, each at its own price.
   */
  available_days?: number[] | null;
  /** A picture of the item, when a venue or an admin has added one (0062). */
  image_url?: string | null;
  /** How many accounts recommend it (0063). Kept by a trigger; never written directly. */
  recommend_count?: number;
  /**
   * What the dish is, as Gemini read it (0096, menuUnderstand.ts): a full
   * plate, a light one, a side, a pastry, a drink. Null until read, and then
   * the planner falls back to the menu's own category and its name rules.
   */
  dish_role?: "main" | "light" | "side" | "starter" | "dessert" | "pastry" | "snack" | "drink" | "addon" | null;
  /** When people eat it: breakfast and brunch plates end at noon (planner.ts). */
  meal_time?: "breakfast" | "brunch" | "anytime" | null;
  /** Food only, finer: soup, burger, rice_dish, swallow, grill, steak, pastry... (0096). */
  dish_type?: string | null;
  /** Drinks only: still_water, fresh_juice, iced_tea, cocktail, local_beer, red_wine, whisky, shot... */
  drink_kind?: string | null;
  /** A few words from a fixed list: chicken, grilled, ghanaian, sharing... (0096). */
  dish_tags?: string[] | null;
}

/**
 * Something a venue does every week, on a given day.
 *
 * Distinct from EventRow, which is a dated one-off happening somewhere in the
 * city. This is a property of the venue, like its opening hours, and it uses
 * the same conventions: weekday 0 is Sunday, times are minutes from midnight,
 * and an end at or before the start runs into the next day.
 */
export interface VenueSchedule {
  id: string;
  venue_id: string;
  weekday: number;
  starts_minute: number;
  ends_minute: number;
  title: string;
  /** Null is no cover, or nobody recorded one. Never added to a plan's total. */
  cover_ghs: number | null;
  notes: string | null;
  is_active: boolean;
  /** Absent before migration 0067, which is everyone. */
  audience?: Audience;
}

export interface EventRow {
  id: string;
  title: string;
  venue_id: string | null;
  area_id: string;
  event_date: string;
  start_time: string | null;
  cost_ghs: number | null;
  category: string;
  source_url: string | null;
  /** Who can come. Absent before migration 0067, which is everyone. */
  audience?: Audience;
  /**
   * What the night is, in the organiser's words. Optional, because a build
   * running against a database without migration 0058 has no such column.
   */
  description?: string | null;
  /**
   * The event's own picture, usually a poster. Null means nobody has added
   * one, and the stop falls back to the venue's. Optional, because a build
   * running against a database without migration 0036 has no such column.
   */
  image_url?: string | null;
  /**
   * Whoever is running this event, in their own words.
   *
   * Not a venue phone and never treated as one. The approval queue in
   * migrations 0013, 0014 and 0028 exists because every number in it was read
   * off somebody else's Instagram and might be wrong; this one was typed by
   * the organiser about their own event, so there is nothing to verify and
   * nothing to queue behind. Null means nobody gave one, which is not the
   * same as the venue having no number.
   *
   * Optional, because a build running against a database without migration
   * 0046 has no such column.
   */
  contact_phone?: string | null;
  /**
   * Who is running it and their logo, copied from the event planner (0071).
   * Optional: absent before that migration, and on events nobody organises.
   */
  organiser_name?: string | null;
  organiser_logo_url?: string | null;
  /**
   * What this night is like, as distinct from what the venue usually is. A
   * warehouse is not "loud" on a Tuesday and is on the night of the rave.
   * Empty falls back to the venue's own tags rather than to nothing.
   */
  vibe_tags?: string[];
  /** Whether this night needs booking, whatever the venue normally does. */
  reservation_required?: boolean;
  /** Where this night is booked, if not through the venue. */
  booking_url?: string | null;
  /** A cinema showing rather than an organised night (src/lib/movies.ts). */
  kind?: "movie";
  /** A film's running time, so its stop lasts as long as the film. */
  runtime_mins?: number | null;
  /** Which film a showing is of, the same at every cinema: PlanInputs.film is matched against it. */
  film_slug?: string;
  /**
   * The same thing at the same place on three or more dates within a fortnight
   * either side (matching.ts): a daily Gaderin listing or a weekly regular,
   * rather than a night that happens once. Set by the server per request.
   */
  recurring?: boolean;
  /** An activity (a class, a session) rather than an event (0122). Absent before it; see eventKind.ts. */
  is_activity?: boolean | null;
  is_active: boolean;
}

/**
 * Who the plan is for. Asked only when the outing is a pair, and only to make
 * the copy read naturally, never to filter venues. "unspecified" is the
 * default and always a valid answer.
 */
export type Gender = "unspecified" | "female" | "male";

/**
 * Who a night is open to. "women" and "men" are nights nobody else may come
 * to; a ladies' night that lets everybody in and the women in free is
 * "everyone", with the perk in its notes.
 */
export type Audience = "everyone" | "women" | "men";

/**
 * Who is going on a plan, as far as ladies-only nights are concerned.
 * Mixed unless somebody says otherwise, and only "ladies" or "guys" opens a
 * night that is for one of them.
 */
export type Crew = "mixed" | "ladies" | "guys";

/** Derived from Gender for copy; no longer asked directly. */
export type Pronoun = "they" | "she" | "he";

/**
 * Which kinds of stop the outing is made of.
 *
 * "Everything" lets the time of day shape the evening. The rest are asked for
 * deliberately, a bar crawl and a dinner-then-drinks evening are different
 * requests, and inferring one from a vibe tag got it wrong often enough that
 * it is worth one tap to be told.
 */
export type PlanFocus = "everything" | "food" | "drinks" | "activities";
/** A focus that narrows the outing; "everything" is the absence of one. */
export type NarrowFocus = Exclude<PlanFocus, "everything">;

/**
 * What kind of kitchen. Accra eats two ways and a chop bar and a
 * Mediterranean place are both type = "restaurant".
 */
export type PlanCuisine = "either" | "local" | "continental";

/** How dressed-up the evening should be. */
export type Formality = "either" | "casual" | "fancy";

/**
 * Whether the evening should involve alcohol.
 *
 * Steers what gets ordered, not where they are taken. A bar serves coffee and
 * mocktails, and excluding every lounge from somebody who does not drink would
 * shrink an already thin catalogue over a preference that only concerns what
 * goes in the glass.
 */
export type AlcoholChoice = "either" | "none";

/**
 * What somebody does not eat (28 Oct 2026). Food only: drinking is AlcoholChoice.
 * A filter on every menu, read from Gemini's dish tags where it has them
 * (planner.ts, dietMenu), strict about plates: a vegetarian main is a dish
 * marked vegetarian, never one that merely names no meat.
 */
export type Diet = "vegetarian" | "vegan" | "no_pork" | "no_beef" | "no_seafood";

/**
 * Where a plan was started from. Recorded with each generate request so the
 * Home and onboarding redesign can be judged by what people actually tap.
 */
export type PlanEntry =
  | "home_row"
  | "home_all"
  | "home_season"
  // The redesign's "Plan a night" (2 Nov 2026), which asks the occasion first.
  | "home_cta"
  // The photo at the top of Home (1 Jan 2027): "Plan it" builds at once, with its tags as the answers.
  | "home_photo"
  | "tab_plus"
  | "onboarding"
  | "quick_action"
  | "widget"
  | "push_birthday"
  // The nudges (nudges.ts, 0100): what each one led to.
  | "push_weekend"
  | "push_new"
  | "push_lapsed"
  | "plans_empty"
  | "repeat"
  // A film's page: "Plan a night around it" (26 Dec 2026).
  | "film"
  // A place's page: "Plan around it" (1 Jan 2027).
  | "venue"
  // An event's page, or an activity's (2 Jan 2027). Before that these were counted as "chat".
  | "event"
  | "chat"
  | "deeplink";

export interface PlanInputs {
  areaIds: string[];
  areaNames: string[];
  surpriseMe: boolean;
  /** 1 = a solo outing. Drives portions, table size and the whole budget. */
  partySize: number;
  /** Names of the others, for groups. Optional and purely for warmth in copy. */
  companions: string[];
  budget: number;
  /**
   * They are driving themselves, so the budget buys no taxis.
   *
   * Every plan used to spend roughly a fifth of its money getting between
   * stops, and for somebody with a car that fifth was never going to be spent:
   * it was simply missing from the table. Saying so puts it back into the
   * food, the drinks and the things to do, which is where they were going to
   * spend it anyway.
   *
   * Undefined behaves as false, so a plan made before this still loads. Read
   * through isDriving in budget.ts rather than directly: a zero budget cannot
   * pay for a taxi whether or not this was ticked.
   */
  driving?: boolean;
  date: string; // ISO yyyy-mm-dd
  startTime: string; // e.g. "17:30"
  hours: number; // duration of the outing
  /**
   * How many places they want to go, when they have said.
   *
   * Inferred from the duration until now, which is a guess about intent
   * dressed up as arithmetic: four hours is a long dinner for one person and
   * four stops for another, and nothing in the questionnaire let them settle
   * it. Undefined, or anything under two, means the old inference still runs.
   */
  stops?: number;
  vibes: string[];
  focus: PlanFocus;
  /**
   * Up to two narrowed focuses, when more than one was chosen: "mostly food"
   * and "mostly drinks" together. Wins over `focus` when present; `focus` is
   * kept, set to the first of these, for anything that reads only one.
   */
  focuses?: NarrowFocus[];
  cuisine: PlanCuisine;
  /**
   * Specific kitchens, when somebody named one.
   *
   * Separate from `cuisine`, which is the coarse local / continental / either
   * question and stays because it is the one most people can answer. This is
   * for the person who wants Korean: it narrows which venues are considered
   * and, more usefully, which half of a mixed menu gets ordered from.
   *
   * Empty or absent means no preference, which is not the same as "any is
   * equally good" -- it means nobody was asked.
   */
  cuisines?: string[];
  formality: Formality;
  /** Undefined behaves as "either", so a plan made before this still loads. */
  alcohol?: AlcoholChoice;
  occasion: Occasion;
  /**
   * Which city the outing happens in, and so which areas it can use.
   *
   * Areas always carried a city and nothing ever read it, so when Kumasi
   * arrived it arrived as a neighbourhood of Accra: "Surprise me" could put a
   * Kumasi restaurant beside an Osu bar. Absent means Accra, which is every
   * plan made before this existed.
   */
  city?: string;
  /**
   * How far past the chosen areas to look, in km. 0 is only those areas.
   * Absent means the default nearby reach (DEFAULT_RADIUS_KM): an area is an
   * anchor, not a wall, and the place 300 m over the boundary is fair game.
   */
  radiusKm?: number;
  /**
   * Plan around a point rather than named areas: the phone's location, when
   * somebody chose "near me". Used once for this plan, never stored apart
   * from the plan itself.
   */
  near?: { lat: number; lng: number };
  /**
   * Include a spa or wellness stop. Only honoured for one or two people, and
   * never for a family day or a business meeting.
   */
  wellness?: boolean;
  /**
   * Which treatment the spa stop is for. Absent means a massage: see
   * WELLNESS_KINDS in planConstants.
   */
  wellnessKind?: "massage" | "facial" | "nails" | "any";
  /**
   * Every treatment wanted, one of each booked at the same spa. Wins over
   * wellnessKind; empty means any single treatment.
   */
  wellnessKinds?: ("massage" | "facial" | "nails")[];
  /**
   * A film in the evening: the plan is built round a real showing at a
   * cinema (cinema_showtimes, 0086), of one of these genres, any when empty.
   * See MOVIE_GENRES and MOVIE_PRICE_GHS in planConstants.
   */
  movie?: boolean;
  /**
   * A night of events, back to back, and nothing else (eventNight.ts, 30 Oct
   * 2026): films, classes and workshops arrived at by their start, bands and
   * parties dropped into while they are on. No meal unless one is an event.
   */
  eventNight?: boolean;
  /**
   * An event this plan is built around (Durobot's "Plan around it", owner
   * 26 Nov 2026): the planner puts it in, wherever it is, and plans the rest
   * of the outing around it, as a spotlit event is (spotlight.ts).
   */
  eventId?: string;
  /**
   * A place this plan is built around ("Plan around it" on its page, 1 Jan
   * 2027). It is in every plan that comes back, in a stop of its own kind,
   * with the rest of the outing near it. When it cannot be (shut all that
   * day, no price on file), the answer says so and nothing is put in its
   * place.
   */
  venueId?: string;
  movieGenres?: string[];
  /**
   * One film and no other, by its slug ("dune-part-three"): "Plan a night
   * around it" on the film's page (26 Dec 2026). Sent with movie: true.
   */
  film?: string;
  /**
   * The showing of it they picked, by its id. Tried before the film's other
   * showings that day; ignored once the plan is moved to another date.
   */
  showing?: string;
  /**
   * False when the person declined sending their answers to Anthropic
   * (guideline 5.1.2(i)). The plan is unaffected -- our own code builds it --
   * and only its description falls back to plain text. Absent means an
   * older build, which predates the question.
   */
  ai?: boolean;
  /** Which entry point started the plan, for counting only (0085). */
  entry?: PlanEntry;
  /**
   * The person moved the budget themselves. Absent or false: they kept the
   * one the occasion starts at (defaultBudgetFor). Counting only (0097).
   */
  budgetChosen?: boolean;
  /** What they do not eat. Absent or empty: anything. */
  diet?: Diet[];
  /**
   * Include places we hold no menu for, priced from what similar places
   * charge and said to be an estimate (29 Oct 2026). Chosen only where they
   * suit better than a place with a menu. Absent: an older build, which never
   * offered it; false: offered and left off, so a plan that finds nothing may
   * suggest it.
   */
  estimates?: boolean;
  /** "I'm visiting Ghana" (0106): sights charge their visitor price where one is known. */
  visitor?: boolean;
  /**
   * Answers to the occasion's own question, keyed by field. Whose birthday it
   * is, what someone graduated in, what a solo day is for, the things that
   * make a plan specific rather than generically correct.
   */
  occasionDetail: Record<string, string>;
  /** Who is going, for ladies-only and men-only nights. Absent is mixed. */
  crew?: Crew;
  partner: {
    name: string; // optional display name ("" allowed)
    gender: Gender;
    food: string;
    place: string;
    interests: string;
    avoid: string;
  };
}

/* ── Itinerary shape returned by the model (also embedded in the prompt) ── */

/** A venue's charges, carried on a stop so an edited order can be recharged. */
export interface ChargeRates {
  service_pct?: number | null;
  tax_pct?: number | null;
}

/** One line a venue adds to the bill: "Service charge 10%", GHS 45. */
export interface StopCharge {
  label: string;
  ghs: number;
}

export interface ItineraryOrder {
  item: string;
  qty: number;
  price_ghs: number; // total for qty, from real menu_items
  /** The cover at the door, which no service charge or tax is added to. */
  door?: boolean;
  /**
   * What the menu says about the dish, quoted, where it says anything.
   *
   * Kitchens name things for regulars, not for strangers: "Jollof Special",
   * "Chairman", "Mr Nice". The note is the only place a plan can say what
   * that actually is, and until now it was dropped when the order was built
   * -- the information existed one table away and never reached the person
   * deciding whether to go.
   *
   * Optional, because a plan saved before this existed has none. Absent and
   * empty mean the same thing here: nobody wrote one down.
   */
  note?: string | null;
  /**
   * Why this dish, where there is a reason worth a line (28 Oct 2026): what
   * the place is known for, what people recommend, what this person tends to
   * pick. Absent on most lines, and on every plan saved before it existed.
   */
  why?: string | null;
  /**
   * A guess at the bill where we hold no menu, not something on one: the
   * range a head (Venue.estimate), so the total's range follows a swap.
   */
  estimate?: { low: number; high: number };
}

export type Occasion =
  | "first_date"
  | "anniversary"
  | "date_night"
  | "friend_outing"
  | "birthday"
  | "graduation"
  | "celebration"
  | "solo_day"
  /**
   * The two that are not a night out.
   *
   * Every occasion above is an evening with somebody you like. These are a
   * morning coffee that decides something, and a Saturday with children in
   * tow, and they want opposite things from the same catalogue: one quiet
   * place that will let you sit for an hour, or somewhere nobody minds noise.
   */
  | "business_meeting"
  | "family_day";

export interface ItineraryStop {
  venue_id: string;
  kind: "venue" | "event";
  /**
   * What sort of place this is, carried so the card can offer the right
   * actions without fetching the venue again.
   *
   * "Menu" is the wrong word for a bowling alley, and until this was here the
   * card had no way to tell one from a restaurant: the stop knew its name, its
   * area and its price, and nothing about what it was. Optional, because a
   * plan saved before this existed has no value for it and must still render.
   */
  venue_type?: VenueType;
  name: string;
  area: string;
  arrival_time: string; // "5:30 PM"
  duration_mins: number;
  label: string; // e.g. "DINNER", "MUSIC & DESSERT"
  what_to_do: string; // one sentence, for activities/events
  orders: ItineraryOrder[]; // [] for pure activities
  /**
   * What the venue adds on top of the orders, and the rates they came from.
   * Absent on plans made before charges were recorded, and on venues with
   * none recorded.
   */
  charges?: StopCharge[];
  charge_rates?: ChargeRates | null;
  /** Total for the whole party at this stop, charges included. */
  est_cost_ghs: number;
  why_this_fits: string;
  image_url: string | null;
  /**
   * Every picture for this stop, in the order they should be shown.
   *
   * The event's own poster first where there is one, because that is what the
   * stop is for, then the venue's hero, then the rest of its gallery.
   * image_url stays alongside rather than being replaced: a plan saved before
   * this existed has only that field, and every card must still render.
   */
  images?: string[];
  google_maps_url?: string | null;
  /**
   * Where the venue is, for a ride app's drop-off. Absent on plans made before
   * this existed; a ride link then falls back to the name and area.
   */
  lat?: number | null;
  lng?: number | null;
  /**
   * The venue's Instagram, as recorded. Null means nobody has found one, which
   * is not the same as the venue not having one, and the card says so by
   * showing the action greyed rather than by hiding it.
   */
  instagram_handle?: string | null;
  reservation_required?: boolean;
  reservation_requested?: boolean; // set client-side once a request is sent
  /**
   * What is on here that night, when the evening was built around it.
   *
   * Separate from `kind`, which says what `venue_id` points at. A stop with an
   * event is still a venue stop: it has a menu, coordinates and a map link,
   * and the event is the reason it was chosen rather than an alternative to
   * being a place. Absent on every stop the planner picked on its own merits.
   */
  event?: {
    id: string;
    title: string;
    start_time: string | null;
    /** The poster, when there is one. Leads the stop's pictures. */
    image_url?: string | null;
    /**
     * Who to call about the event itself, where the organiser gave a number.
     *
     * Kept on the event and not merged into the venue's, because they are
     * different promises. The venue's number is checked and reaches the venue
     * for as long as it exists; this one reaches whoever is running one night
     * and is meaningless the morning after. A stop can carry both, and the
     * app says which is which rather than offering two identical buttons.
     */
    contact_phone?: string | null;
    /** Who is running the night and their logo, for the card (0071). */
    organiser_name?: string | null;
    organiser_logo_url?: string | null;
    /** A class or a session rather than an event, for the stop's label (eventKind.ts). Absent on older plans. */
    activity?: boolean;
    /** Where this night is booked, when it is booked somewhere of its own. */
    booking_url?: string | null;
    /** What the night is, a sentence or two. Absent on plans made before 0058. */
    description?: string | null;
    /**
     * Whether this night needs booking, as distinct from whether the venue
     * usually does. A restaurant that takes walk-ins still sells tickets for
     * the one night a year it puts a band on.
     */
    reservation_required?: boolean;
    /** Who can come, so the card can say "ladies only". Absent is everyone. */
    audience?: Audience;
  } | null;
  /**
   * What the venue does every week that is on while you are here, already
   * worded: "Karaoke, Thursdays 21:00 to 01:00, GHS 20 in".
   *
   * Distinct from `event`, which is a dated one-off the whole evening was
   * built around. This is a property of the place, like its opening hours, and
   * a stop can carry both. Absent on plans saved before this existed.
   */
  whats_on?: string[];
  /**
   * Runners-up for this slot, chosen at the same time as the stop itself.
   * A swap is then a local substitution rather than another model call.
   */
  alternates?: StopAlternate[];
  /**
   * Group plans (0083): each person orders for themselves here, so orders
   * holds only what everyone pays and each person sees their own order
   * separately. Absent on every other plan.
   */
  own_orders?: boolean;
}

export interface StopAlternate {
  venue_id: string;
  /** Carried for the same reason as on the stop: a swap can change the kind. */
  venue_type?: VenueType;
  name: string;
  area: string;
  image_url: string | null;
  /** Carried for the same reason as image_url: a swap changes the pictures. */
  images?: string[];
  /** Likewise: a swap changes whose Instagram the card points at. */
  instagram_handle?: string | null;
  google_maps_url: string | null;
  lat?: number | null;
  lng?: number | null;
  reservation_required: boolean;
  orders: ItineraryOrder[];
  charges?: StopCharge[];
  charge_rates?: ChargeRates | null;
  est_cost_ghs: number;
  why_this_fits: string;
  /*
   * What belongs to this venue alone on the card, carried so a swap changes
   * all of it. Set when a stop rotates into the queue; absent on the
   * planner's own alternates, which have no event, no written lines and no
   * label of their own yet.
   */
  label?: string;
  what_to_do?: string;
  whats_on?: string[];
  event?: ItineraryStop["event"];
}

/**
 * How much of a plan rests on estimates.
 *
 * Carried on the itinerary so the client can decide between an exact total and
 * a range without re-deriving it from every stop.
 */
/**
 * A place, event or film Durobot named in a reply, shown as a card under it
 * (chat/cards.ts, 31 Oct 2026): a picture, a few facts, and what to do next,
 * instead of the same facts typed out as a list.
 */
export interface ChatCard {
  /** "fact": a guide answer (ghana_guide), sent only to apps that say they draw it. */
  kind: "venue" | "event" | "film" | "fact";
  title: string;
  /** Where and when, in one line: "Osu · Restaurant", "Bistro 22 · Sat 31 Oct, 7pm". */
  subtitle: string;
  /** The price, or the showings, in one line. */
  detail: string | null;
  image_url: string | null;
  /** The venue to open, for a venue or an event held at one. */
  venue_id: string | null;
  /** The event itself, for an event card: its own page, and the plan built around it. */
  event_id?: string | null;
  /** The film, for a film card: its own page in the app (/film/<slug>). */
  film_slug?: string | null;
  /** An activity (a class, a session) rather than an event, for the card's label (eventKind.ts). */
  activity?: boolean;
  lat: number | null;
  lng: number | null;
  /** For planning around an event or a film: its day and start (YYYY-MM-DD, HH:MM). */
  date: string | null;
  start: string | null;
  /** Tickets or showtimes, where there is a page for them; for a fact, its source. */
  link: string | null;
  /** A fact's topic, for its icon: emergency, safety, entry, health, money... */
  topic?: string;
  /** Numbers a fact gives, each a call button. */
  phones?: string[];
}

/**
 * One line of a list of what is on (ChatList): a night on its day, or
 * something to do on the first day it can be done.
 */
export interface ChatListRow {
  /** Its own page in the app. Null for a venue's weekly night, which opens the venue. */
  id: string | null;
  title: string;
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM. Null when no time is on file. */
  start: string | null;
  /** The place and its area: "Bella Dolce Vita, Osu". */
  where: string | null;
  /** Cedis a person. 0 is free, null is not recorded. */
  price: number | null;
  image: string | null;
  /** When it is on, for what is on more than the one day: "Every Thursday", "Most days", "From Sat 2 Jan". */
  note?: string;
  /** "Ladies only" or "Men only": a night nobody else can come to. */
  who?: string;
  venue_id?: string;
}

/**
 * Everything on for the days somebody asked Durobot about, which the app
 * draws under the reply as a list by day (chat/eventList.ts, 31 Dec 2026).
 */
export interface ChatList {
  /** The days asked about, first and last: YYYY-MM-DD. */
  from: string;
  to: string;
  /** They asked what is on, so it is shown whole. Otherwise it waits behind a button, under the few Durobot suggested. */
  open: boolean;
  /** How many different things each kind holds. One on three days is three rows and counts once. */
  counts: { events: number; activities: number };
  /** Nights of their own and venues' weekly nights, by day. */
  events: ChatListRow[];
  /** Classes, tours and the rest: once each, on the first of their days. */
  activities: ChatListRow[];
}

export interface PriceConfidence {
  /** True when every stop was priced from a menu or a stated rate. */
  exact: boolean;
  /** Low and high ends of the total, equal to each other when exact. */
  low: number;
  high: number;
  /** Stops whose price is an estimate, by name, for an honest footnote. */
  estimatedStops: string[];
}

export interface TransportHop {
  from: string;
  to: string;
  mins: number;
  cost_ghs: number; // always an estimate
}

export interface Itinerary {
  /** One generated plan, so what is done with its stops can be read together (plan_signals, 0089). */
  plan_key?: string;
  title: string;
  date: string;
  summary_route: string; // "Osu → Labone → Cantonments"
  stops: ItineraryStop[];
  hops: TransportHop[]; // hops[i] sits between stops[i] and stops[i+1]
  food_total_ghs: number;
  transport_total_ghs: number;
  est_total_ghs: number;
  /**
   * Whether that total can be stated as a figure or only as a range.
   * Optional so a plan generated before this existed still renders.
   */
  price_confidence?: PriceConfidence;
  budget_note: string | null; // honest note when budget is tight
  /**
   * Something the plan could not do as asked, said where it is seen: under
   * the budget, not behind its info button. "No horror showing fits this
   * evening", "There was not enough in Osu alone".
   */
  notice?: string | null;
  personal_summary: string; // "Built around them" card text
  /** Set on a group outing's plan: the totals are what everyone pays, not anyone's whole evening. */
  group?: { code: string };
}

export type GenerateResponse =
  | {
      status: "ok";
      itinerary: Itinerary;
      /**
       * Set when the chosen areas could not fill the plan alone and the
       * planner reached further: how far, and which areas it used. The plan
       * says so in its budget note; this is for the demand log.
       */
      reached?: { km: number; areas: string[] };
      /**
       * Set when the place they planned around (PlanInputs.venueId) is shut
       * at the time they gave, so the outing starts when it can be had. The
       * plan's notice says so; this keeps the app's own answers true to it.
       */
      moved?: { startTime: string };
    }
  | {
      status: "no_match";
      headline: string;
      message: string;
      suggestions: {
        label: string;
        // set_date and clear_venue are for a plan around a place, which only a build that knows them can ask for (1 Jan 2027).
        action: "widen_area" | "raise_budget" | "clear_focus" | "clear_wellness" | "include_estimates" | "clear_event_night" | "set_date" | "clear_venue";
        value?: number;
        /** For set_date: YYYY-MM-DD. */
        date?: string;
      }[];
    }
  | { status: "error"; message: string };

export type ReservationStatus = "requested" | "sent" | "confirmed" | "declined" | "cancelled";

export interface ReservationRequest {
  id: string;
  venue_id: string | null;
  venue_name: string;
  user_id: string | null;
  plan_slug: string | null;
  party_size: number;
  reservation_date: string;
  arrival_time: string;
  guest_name: string | null;
  status: ReservationStatus;
  channel: string;
  created_at: string;
}

export interface SavedPlan {
  id: string;
  user_id: string | null;
  share_slug: string;
  inputs: PlanInputs;
  itinerary: Itinerary;
  total_budget_ghs: number;
  estimated_total_ghs: number;
  /** A line from whoever made the plan, shown on the shared card. */
  planner_note: string | null;
  created_at: string;
}
