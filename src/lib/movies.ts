import { createClient } from "@supabase/supabase-js";
import { DEFAULT_CITY, MOVIE_PRICE_GHS, focusesOf } from "./planConstants";
import type { EventRow, Occasion, PlanInputs } from "./types";

/**
 * A plan's film: the evening's showings at the cinema, as events.
 *
 * Read when someone ticks "Catch a movie", and, since 18 Dec 2026, for an
 * evening where nobody asked for anything in particular (filmByDefault
 * below). Showings are not events in the ordinary sense and are never
 * offered as what's on: a hundred a week at two cinemas would otherwise be
 * the evening's "what's on" in every plan near Accra Mall. Loaded, they
 * become events like any other, and the planner builds the night round one
 * (see the anchor in planner.ts).
 *
 * cinema_showtimes (0086) is service role only, like every table since 0080,
 * so this reads it with the service key, server side. Anything wrong (no
 * table, no key, no showings) is no film rather than a failed plan.
 */

type ShowtimeRow = {
  id: string;
  venue_id: string | null;
  cinema_name: string;
  film_slug: string;
  title: string;
  runtime_mins: number | null;
  genres: string[] | null;
  language: string | null;
  film_url: string | null;
  poster_url: string | null;
  show_date: string;
  show_time: string;
};

/** The genres asked for, matched loosely: "sci-fi" is "Sci-fi". */
export function genreFits(genres: string[] | null | undefined, wanted: string[] | undefined): number {
  if (!wanted?.length) return 1;
  const have = new Set((genres ?? []).map((g) => g.toLowerCase()));
  return wanted.filter((w) => have.has(w.toLowerCase())).length;
}

/*
 * A film nobody asked for (owner, 18 Dec 2026: "put movies in plans even if
 * they dont select anything specific coz usually people dont get to that
 * question"). "Catch a movie" sits on the shape step, deep in the questions,
 * and most plans are made before anyone reaches it: in the 30 days to 18 Dec
 * no saved plan had a film in it, while Silverbird showed 14 films a week.
 *
 * So an evening left open gets a film when one suits it. Each rule below is
 * a way the plan already said something else:
 * - a film was asked for, or a night of events, or a particular event: those
 *   have their own handling;
 * - "Catch a movie" ticked and then unticked, which is a no; Durobot and
 *   trip days send the same no, since Durobot builds exactly what the
 *   conversation asked for and a visitor's day is for the sights;
 * - outside Accra, where there is no cinema in the listings;
 * - a meeting; a family day gets only family and animated films (below);
 * - one place, under four hours, or a spa stop: dinner, the ride and a
 *   two-hour film take about four (four hours is the commonest plan: 29 of
 *   the 74 saved in the 60 days to 18 Dec);
 * - mostly food or mostly drinks (a narrowed focus without activities);
 * - a vibe a film does not answer: the beach, dancing, a sporty day;
 * - a budget that cannot pay the ticket and still leave a proper meal
 *   (FILM_DEFAULT_MEAL_GHS each), so the film never thins the dinner out,
 *   the owner's rule that meals are intentional.
 * The planner then puts a film in only when no one-off night is on, the
 * cinema is within FILM_DEFAULT_KM, and a showing fits (planner.ts), and the
 * film's swaps include ordinary places, so it is easy to take out.
 */
const FILM_DEFAULT_OCCASIONS: ReadonlySet<Occasion> = new Set<Occasion>([
  "first_date",
  "anniversary",
  "date_night",
  "birthday",
  "graduation",
  "celebration",
  "friend_outing",
  "solo_day",
  "family_day",
]);
/** Vibes that ask for something a cinema is not (VIBES in planConstants, lowercased). */
const NOT_A_FILM_VIBES: ReadonlySet<string> = new Set(["beach", "dancing", "club hopping", "sporty", "outdoorsy", "picnic", "adventurous", "lively"]);
/** What each person should still have for the meal once the ticket is paid. */
export const FILM_DEFAULT_MEAL_GHS = 200;
/** How far from the plan an unasked-for film may be: Accra Mall from Osu is about 7 km. */
export const FILM_DEFAULT_KM = 10;
/** A family day's films: Silverbird tags its children's films with one of these. */
const FAMILY_GENRES = ["family", "animation"];

export function filmByDefault(inputs: PlanInputs): boolean {
  // True was asked for (its own handling); false is a no.
  // Nor beside a place they chose: that is already the thing the outing is for (PlanInputs.venueId).
  if (inputs.movie !== undefined || inputs.eventNight || inputs.eventId || inputs.venueId) return false;
  if ((inputs.city ?? DEFAULT_CITY) !== DEFAULT_CITY) return false;
  if (!FILM_DEFAULT_OCCASIONS.has(inputs.occasion)) return false;
  if (inputs.stops === 1 || inputs.hours < 4 || inputs.wellness) return false;
  const focuses = focusesOf(inputs);
  if (focuses.length && !focuses.includes("activities")) return false;
  if ((inputs.vibes ?? []).some((v) => NOT_A_FILM_VIBES.has(v.toLowerCase()))) return false;
  return inputs.budget / Math.max(1, inputs.partySize) >= MOVIE_PRICE_GHS + FILM_DEFAULT_MEAL_GHS;
}

/** A film for children, by Silverbird's genres: the only kind a family day is offered unasked. */
export function familyFilm(genres: string[] | null | undefined): boolean {
  return (genres ?? []).some((g) => FAMILY_GENRES.includes(g.toLowerCase()));
}

/** A service-role client for cinema_showtimes, or null without the key. */
function showtimesDb() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}

export type Showing = ShowtimeRow & { genres: string[] };

/**
 * Every showing between two dates, for Durobot's search_films. Nothing when
 * the table, the key or the listings are missing.
 */
export async function listShowtimes(from: string, to: string): Promise<Showing[]> {
  const db = showtimesDb();
  if (!db) return [];
  try {
    const { data, error } = await db
      .from("cinema_showtimes")
      .select("id,venue_id,cinema_name,film_slug,title,runtime_mins,genres,language,film_url,poster_url,show_date,show_time")
      .eq("is_active", true)
      .gte("show_date", from)
      .lte("show_date", to)
      .order("show_date")
      .order("show_time")
      .limit(1000);
    if (error || !data) return [];
    return (data as ShowtimeRow[]).map((r) => ({ ...r, genres: r.genres ?? [] }));
  } catch {
    return [];
  }
}

export async function movieEvents(inputs: PlanInputs): Promise<EventRow[]> {
  const unasked = !inputs.movie && filmByDefault(inputs);
  if (!inputs.movie && !unasked) return [];
  // A family day nobody asked a film for is offered children's films only.
  const suits = (genres: string[] | null) => !(unasked && inputs.occasion === "family_day") || familyFilm(genres);
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE;
  if (!url || !key) return [];
  try {
    const db = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await db
      .from("cinema_showtimes")
      .select("id,venue_id,cinema_name,film_slug,title,runtime_mins,genres,language,film_url,poster_url,show_date,show_time")
      .eq("show_date", inputs.date)
      .eq("is_active", true)
      .not("venue_id", "is", null)
      .limit(500);
    if (error || !data) return [];
    return (data as ShowtimeRow[])
      // The film a plan is built round comes whatever its genre; the others stay, to swap it for.
      .filter((r) => (inputs.film && r.film_slug === inputs.film) || (genreFits(r.genres, inputs.movieGenres) > 0 && suits(r.genres)))
      .map((r) => ({
        id: `movie:${r.id}`,
        kind: "movie" as const,
        title: r.title,
        venue_id: r.venue_id,
        // Placed by its venue; an empty area is never filtered out by scope.
        area_id: "",
        event_date: r.show_date,
        start_time: r.show_time,
        cost_ghs: MOVIE_PRICE_GHS,
        category: "movie",
        source_url: r.film_url,
        description: [
          r.runtime_mins ? `${r.runtime_mins} min` : null,
          (r.genres ?? []).join(", ") || null,
          r.language,
        ]
          .filter(Boolean)
          .join(" · "),
        image_url: r.poster_url,
        booking_url: r.film_url,
        organiser_name: r.cinema_name,
        runtime_mins: r.runtime_mins,
        film_slug: r.film_slug,
        vibe_tags: (r.genres ?? []).map((g) => g.toLowerCase()),
        audience: "everyone" as const,
        reservation_required: false,
        is_active: true,
      }));
  } catch {
    return [];
  }
}
