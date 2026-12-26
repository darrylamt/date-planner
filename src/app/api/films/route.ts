import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { filmAbouts, filmsFrom, leadMins, readShowings, stillToCome } from "@/lib/films";
import { MOVIE_PRICE_GHS } from "@/lib/planConstants";

/*
 * What's on at the cinema, for the app's film pages and its Movies list
 * (26 Dec 2026). Every film with a showing still to come, each showing, and
 * what the film is about where Wikipedia has a page that is certainly it.
 *
 * Showtimes are service-role only (0086), so the app asks here rather than
 * the database. Kept a quarter of an hour at the edge: they change once a
 * day, when the 3:30 run reads Silverbird's site. Not longer, or the first
 * person on a Friday would be shown last week.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Asked once a day, and again when the films change: they are part of the key. */
const abouts = unstable_cache(filmAbouts, ["film-about-1"], { revalidate: 86_400 });

type VenueRow = { id: string; lat: number | null; lng: number | null; google_maps_url: string | null; phone: string | null; area_id: string | null; areas: { name: string } | null };

export async function GET() {
  try {
    const db = createFreshServiceClient();
    const { films, cinemas } = filmsFrom(await readShowings(db, new Date().toISOString().slice(0, 10)));
    const showing = films.map((f) => ({ ...f, showings: stillToCome(f.showings) })).filter((f) => f.showings.length);

    const ids = cinemas.map((c) => c.venue_id).filter((id): id is string => Boolean(id));
    const [{ data: venues }, about] = await Promise.all([
      ids.length
        ? db.from("venues").select("id,lat,lng,google_maps_url,phone,area_id,areas(name)").eq("is_active", true).in("id", ids)
        : Promise.resolve({ data: [] }),
      // The page is whole without it: a film then says when and where, and not what it is about.
      abouts(showing.map(({ slug, title, release, genres }) => ({ slug, title, release, genres })).sort((a, b) => a.slug.localeCompare(b.slug))).catch((e) => {
        console.error("what the films are about could not be read", e);
        return {} as Awaited<ReturnType<typeof filmAbouts>>;
      }),
    ]);
    const at = new Map(((venues ?? []) as unknown as VenueRow[]).map((v) => [v.id, v]));

    return NextResponse.json(
      {
        // Duro!'s own estimate for a ticket and snacks. Silverbird has the exact ticket price.
        price_ghs: MOVIE_PRICE_GHS,
        cinemas: cinemas.map((c) => {
          const v = c.venue_id ? at.get(c.venue_id) : undefined;
          return {
            ...c,
            venue_id: v ? c.venue_id : null,
            area_id: v?.area_id ?? null,
            area: v?.areas?.name ?? null,
            lat: v?.lat == null ? null : Number(v.lat),
            lng: v?.lng == null ? null : Number(v.lng),
            maps_url: v?.google_maps_url ?? null,
            phone: v?.phone ?? null,
            // How long before the film "Plan around it" starts the outing.
            lead_mins: leadMins(c.id),
          };
        }),
        films: showing.map((f) => ({ ...f, about: about[f.slug] ?? null })),
      },
      { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } }
    );
  } catch (e) {
    console.error("films could not be listed", e);
    return NextResponse.json({ error: "Could not list films." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
