import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { tidyName } from "@/lib/nudges";
import { addDays } from "@/lib/lineupText";
import { filmsFrom, readShowings, stillToCome } from "@/lib/films";
import type { FilmChoice } from "@/lib/filmFlyers";
import { FlyerMaker, type EventChoice, type PhotoChoice, type PlaceChoice } from "./FlyerMaker";

export const dynamic = "force-dynamic";

/*
 * Admin → Flyer maker (owner, 15 Nov 2026): the social media person's own
 * flyers in Duro!'s look. A schedule or a lineup of dates, one event or place
 * with its photo, or an announcement; five colours, three sizes. Photos are
 * chosen from the catalogue, never uploaded or linked, so a flyer only shows
 * what Duro! holds.
 *
 * The events to pick from (owner, 18 Dec 2026: "make the selector better"):
 * every active event in the next 60 days, read in pages (one read stopped at
 * the database's 1,000 rows, three weeks in), one entry per event however
 * many dates it has, so a daily class is one card, not sixty.
 */

const time12 = (t: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

/** A small square of a Cloudinary picture (most events' photos), not the full photo, for a page of cards. */
const thumb = (url: string | null) => {
  if (!url) return null;
  const m = url.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/);
  return m ? `${m[1]}c_fill,w_160,h_160,q_auto,f_auto/${m[2]}` : url;
};

export default async function FlyerMakerPage({ searchParams }: { searchParams: { d?: string; venue?: string } }) {
  const db = await adminDataClient(["social"]);
  const today = new Date().toISOString().slice(0, 10);
  const until = addDays(today, 60);
  type E = {
    id: string;
    title: string;
    event_date: string;
    start_time: string | null;
    cost_ghs: number | null;
    image_url: string | null;
    is_activity: boolean | null;
    venue_id: string | null;
    venues: { name: string; image_url: string | null; areas: { name: string } | null } | null;
    areas: { name: string } | null;
  };
  type V = { id: string; name: string; type: string; image_url: string | null; areas: { name: string } | null };
  const [events, venues, showings] = await Promise.all([
    fetchAllRows<E>(
      (a, b) =>
        db
          .from("events")
          .select("id, title, event_date, start_time, cost_ghs, image_url, is_activity, venue_id, venues(name, image_url, areas(name)), areas(name)")
          .eq("is_active", true)
          .gte("event_date", today)
          .lte("event_date", until)
          .order("event_date")
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: E[] | null; error: unknown }>
    ).catch(() => [] as E[]),
    fetchAllRows<V>(
      (a, b) =>
        db
          .from("venues")
          .select("id, name, type, image_url, areas(name)")
          .eq("is_active", true)
          .order("name")
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: V[] | null; error: unknown }>
    ).catch(() => [] as V[]),
    readShowings(db, today).catch(() => []),
  ]);

  // Films with a showing still to come, and the cinemas each is on at (owner, 26 Dec 2026: flyers for movies).
  const cinema = filmsFrom(showings);
  const filmChoices: FilmChoice[] = cinema.films
    .map((f) => ({ ...f, showings: stillToCome(f.showings) }))
    .filter((f) => f.showings.length)
    .map((f) => ({ ...f, cinemas: cinema.cinemas.filter((c) => f.showings.some((s) => s.cinema === c.id)) }));

  // One entry per event: the same name at the same place, its dates together.
  const groups = new Map<string, E[]>();
  for (const e of events) {
    const key = `${e.title.trim().toLowerCase()}|${e.venue_id ?? ""}`;
    const g = groups.get(key);
    if (g) g.push(e);
    else groups.set(key, [e]);
  }
  const eventChoices: EventChoice[] = [...groups.values()].map((runs) => {
    // Each date once, with its own row (the first listed for that date).
    const on: { date: string; id: string }[] = [];
    for (const r of runs) if (!on.some((o) => o.date === r.event_date)) on.push({ date: r.event_date, id: r.id });
    /*
     * A short run without a gap is one event over days (a festival, up to
     * four); dates with gaps between them repeat, and so does a long unbroken
     * run (a class held daily), so neither crowds out the one-offs.
     */
    const run = on.length <= 4 && on.every((o, i) => i === 0 || o.date === addDays(on[i - 1].date, 1));
    const e = runs[0];
    const cost = e.cost_ghs == null ? null : Number(e.cost_ghs);
    const image = e.image_url ?? e.venues?.image_url ?? null;
    return {
      title: tidyName(e.title),
      on,
      run,
      time: time12(e.start_time),
      venue: e.venues?.name ? tidyName(e.venues.name) : null,
      area: e.venues?.areas?.name ?? e.areas?.name ?? null,
      price: cost == null ? null : cost === 0 ? "Free" : `GHS ${Math.round(cost)}`,
      thumb: thumb(image),
      hasPhoto: Boolean(image),
      activity: Boolean(e.is_activity),
    };
  });

  const placeChoices: PlaceChoice[] = venues.map((v) => ({
    id: v.id,
    name: tidyName(v.name),
    area: v.areas?.name ?? null,
    type: v.type,
    thumb: thumb(v.image_url),
    hasPhoto: Boolean(v.image_url),
  }));

  // The photo picker in the editor: events and places that have one.
  const photos: PhotoChoice[] = [
    ...eventChoices.filter((e) => e.hasPhoto).map((e) => ({ kind: "event" as const, id: e.on[0].id, label: `${e.title} · ${e.on[0].date}` })),
    ...filmChoices.filter((f) => f.poster).map((f) => ({ kind: "film" as const, id: f.showings[0].id, label: f.title })),
    ...placeChoices.filter((p) => p.hasPhoto).map((p) => ({ kind: "venue" as const, id: p.id, label: `${p.name}${p.area ? ` · ${p.area}` : ""}` })),
  ];

  let initial: unknown = null;
  try {
    if (searchParams.d) initial = JSON.parse(Buffer.from(searchParams.d, "base64url").toString("utf8"));
  } catch {
    initial = null;
  }
  return (
    <div className="max-w-[1200px]">
      <h1>Flyer maker</h1>
      <p className="mt-1 max-w-[760px] text-[14px] text-mutedbrown">
        Make a flyer in Duro!&apos;s look. Pick one event for a poster, or several for a schedule; or a film for its poster or showtimes; or a place for its spotlight or menu. The picture
        updates as you type; download it when it looks right. Keep names, dates and prices to what is in Duro!.
      </p>
      <FlyerMaker
        events={eventChoices}
        places={placeChoices}
        films={filmChoices}
        photos={photos}
        initial={initial}
        pickPlace={placeChoices.find((p) => p.id === searchParams.venue) ?? null}
        today={today}
      />
    </div>
  );
}
