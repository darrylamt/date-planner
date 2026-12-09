/**
 * GENERATED, do not edit. Mirrored from src/lib/eventKind.ts.
 *
 * Run `npm run mirror` after changing the web copy.
 */
/*
 * Event or activity (owner, 9 Dec 2026: "a painting class would be an
 * activity, a rave or food festival or party or dj set is an event").
 *
 * An event happens once, or on a night of its own: a rave, a party, a gig, a
 * festival, a play, a club night. An activity is something you go and do,
 * booked most days: a class, a workshop, go-karting, pottery, yoga, a tour.
 *
 * events.is_activity (migration 0122) holds the answer, guessed on insert by
 * the same rule as below (guess_is_activity) and corrected by hand in admin.
 * Before that migration, or on a row read without the column, the guess
 * stands in. Mirrored to the app by npm run mirror; keep it in step with the
 * SQL in 0122.
 */

/** A one-off night, whatever its category: these words make it an event. */
const EVENT_WORDS = /(party|\brave\b|fest|concert|\blive\b|homecoming|\bplays\b|pregame|new year|\brun\b(?! club))/i;
/** Something you go and do: a class or a session. */
const ACTIVITY_WORDS =
  /(\bclass(es)?\b|workshop|masterclass|making|painting|pottery|yoga|pilates|padel|lesson|weaving|tufting|bedazzl|tie\s*&\s*dye|creative club|\bcaf[eé](?![a-z]))/i;
/** Categories that are activities unless the title says otherwise. */
const ACTIVITY_CATEGORIES = new Set(["outdoor", "sports", "workshop", "wellness", "tours", "history", "run_club", "sip_and_paint"]);

type Guessable = { title: string; category: string; source_url?: string | null };

/** The rule, as guess_is_activity() in 0122 has it. */
export function guessIsActivity(e: Guessable): boolean {
  const title = e.title ?? "";
  if (EVENT_WORDS.test(title)) return false;
  if (ACTIVITY_WORDS.test(title)) return true;
  if (/brunch/i.test(title)) return false;
  if (ACTIVITY_CATEGORIES.has(e.category)) return true;
  // Gaderin's arts listings are its studios' daily sessions; a show elsewhere is a night out.
  return e.category === "arts" && /thegaderin\.com/i.test(e.source_url ?? "");
}

/** Whether a listing is an activity: the stored answer, else the guess. */
export function isActivity(e: Guessable & { is_activity?: boolean | null }): boolean {
  return typeof e.is_activity === "boolean" ? e.is_activity : guessIsActivity(e);
}
