import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { filmsFrom, readShowings, stillToCome } from "@/lib/films";
import type { FilmChoice } from "@/lib/filmFlyers";
import { addDays } from "@/lib/lineupText";
import { todayIso } from "@/components/admin/dates";
import { FlyerMaker } from "./FlyerMaker";
import { EVENT_COLUMNS, PLACE_COLUMNS, eventChoices, placeChoice, type EventRow, type PlaceRow } from "./flyerChoices";

export const dynamic = "force-dynamic";

/*
 * The social media person's own flyers in Duro!'s look (owner, 15 Nov 2026).
 * Photos are chosen from what Duro! has, never uploaded or linked.
 *
 * The events of the next 60 days come with the page, one entry each however
 * many dates it has, so a daily class is one card and not sixty. Places are
 * read in the browser, and only when one is looked for (flyerPlaces.ts).
 */
export default async function FlyersPage({ searchParams }: { searchParams: { venue?: string } }) {
  const db = await adminDataClient(["social"]);
  const today = todayIso();
  const [events, showings, venue] = await Promise.all([
    fetchAllRows<EventRow>(
      (a, b) =>
        db
          .from("events")
          .select(EVENT_COLUMNS)
          .eq("is_active", true)
          .gte("event_date", today)
          .lte("event_date", addDays(today, 60))
          .order("event_date")
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: EventRow[] | null; error: unknown }>
    ).catch(() => [] as EventRow[]),
    readShowings(db, today).catch(() => []),
    // Make their flyer, on Ask venues.
    searchParams.venue ? db.from("venues").select(PLACE_COLUMNS).eq("id", searchParams.venue).maybeSingle() : null,
  ]);

  // Films with a showing still to come, and the cinemas each is on at (owner, 26 Dec 2026: flyers for movies).
  const { films, cinemas } = filmsFrom(showings);
  const choices: FilmChoice[] = films
    .map((f) => ({ ...f, showings: stillToCome(f.showings) }))
    .filter((f) => f.showings.length)
    .map((f) => ({ ...f, cinemas: cinemas.filter((c) => f.showings.some((s) => s.cinema === c.id)) }));

  return <FlyerMaker events={eventChoices(events)} films={choices} today={today} venue={venue?.data ? placeChoice(venue.data as unknown as PlaceRow) : null} />;
}
