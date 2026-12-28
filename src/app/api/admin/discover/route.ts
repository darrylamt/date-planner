import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { medianPins } from "@/lib/areaCentroids";
import { ensureAreaId } from "@/lib/areas";
import { fetchAllRows } from "@/lib/fetchAll";
import { fold } from "@/lib/fold";
import { CITY_CENTRES } from "@/lib/neighbourhoods";
import {
  PlacesNotConfigured,
  bandFromPriceLevel,
  discoverPlaces,
  metresBetweenPoints,
  neighbourhoodOf,
  placesConfigured,
  venueTypeFromPlace,
  type AreaForMatch,
} from "@/lib/places";

/**
 * Find venues in an area, and add the ones worth having.
 *
 * The catalogue was built from names someone already knew, which caps it at
 * one person's memory of the city. This turns the job into triage.
 *
 * Discovered venues are created deliberately incomplete: no price, no menu, no
 * vibe tags. They land in the unpriced queue and cannot reach a plan until a
 * human gives them a price, because Google knows a place exists but not what
 * an evening there costs.
 *
 * Any city or town in Ghana. The area is optional: leave it blank to search
 * the whole town, and each result is filed under the neighbourhood Google
 * gives it, with the neighbourhoods found offered back as places to look next.
 */
export const maxDuration = 60;

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("search"),
    what: z.string().min(2).max(80),
    city: z.string().min(2).max(60).default("Accra"),
    area: z.string().max(80).default(""),
  }),
  z.object({
    action: z.literal("add"),
    city: z.string().min(2).max(60).default("Accra"),
    area: z.string().max(80).default(""),
    places: z
      .array(
        z.object({
          id: z.string().min(4),
          name: z.string().min(1),
          address: z.string().default(""),
          lat: z.number().nullable().default(null),
          lng: z.number().nullable().default(null),
          priceLevel: z.string().nullable().default(null),
          rating: z.number().nullable().default(null),
          ratingCount: z.number().int().nullable().default(null),
          primaryType: z.string().nullable().default(null),
          types: z.array(z.string()).default([]),
          /** The neighbourhood this one is filed under, from its address. */
          area: z.string().max(80).nullable().default(null),
        })
      )
      .min(1)
      .max(40),
  }),
]);

export async function POST(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;

  if (!placesConfigured()) {
    return NextResponse.json(
      { error: "Google Places is not configured. Add GOOGLE_PLACES_API_KEY." },
      { status: 501 }
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { supabase } = gate;
  // "cape coast" is Cape Coast, for Google and for the areas made in it.
  const typed = body.city.trim();
  const said = Object.keys(CITY_CENTRES).find((c) => fold(c) === fold(typed)) ?? typed.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());

  try {
    if (body.action === "search") {
      const [found, areas, held] = await Promise.all([
        discoverPlaces(body.what, body.area, { city: said }),
        fetchAllRows<{ id: string; name: string; city: string | null }>((a, b) => supabase.from("areas").select("id, name, city").order("id").range(a, b)),
        fetchAllRows<{ id: string; name: string; area_id: string; lat: number | null; lng: number | null; google_place_id: string | null }>((a, b) =>
          supabase.from("venues").select("id, name, area_id, lat, lng, google_place_id").order("id").range(a, b)
        ),
      ]);
      const city = areas.find((a) => fold(a.city || "Accra") === fold(said))?.city || said;

      // The town's areas, with their middles, to file each result under.
      const middles = medianPins(held);
      const inCity: AreaForMatch[] = areas
        .filter((a) => (a.city || "Accra") === city)
        .map((a) => ({ id: a.id, name: a.name, lat: middles.get(a.id)?.lat ?? null, lng: middles.get(a.id)?.lng ?? null }));

      const areaNames = new Map(areas.map((a) => [a.id, a.name]));
      const ids = new Set(held.map((v) => v.google_place_id).filter(Boolean));
      const byName = new Map<string, typeof held>();
      for (const v of held) byName.set(fold(v.name.trim()), [...(byName.get(fold(v.name.trim())) ?? []), v]);

      const results = found.map(({ addressParts, localities, ...p }) => {
        let where = neighbourhoodOf({ addressParts, localities }, city, inCity, { lat: p.lat, lng: p.lng });
        /*
         * Accra's areas are the catalogue's own, so when the address matched
         * none of them the area searched is the better guess than a district
         * name ("La Dade-Kotopon") that nobody gives as their location.
         */
        if (city === "Accra" && !where?.existing && body.area.trim()) {
          const typedArea = inCity.find((a) => a.name.toLowerCase() === body.area.trim().toLowerCase());
          where = { name: typedArea?.name ?? body.area.trim(), existing: Boolean(typedArea), id: typedArea?.id ?? null };
        }
        /*
         * One we have is Google's own place, or the same name on much the
         * same spot. The same name across town is a branch: every new KFC
         * used to be called one we had.
         */
        const same = byName.get(fold(p.name.trim())) ?? [];
        const elsewhere = (v: (typeof held)[number]) =>
          v.lat != null && v.lng != null && p.lat != null && p.lng != null && metresBetweenPoints({ lat: Number(v.lat), lng: Number(v.lng) }, { lat: p.lat, lng: p.lng }) > 1500;
        const already = ids.has(p.id) || same.some((v) => !elsewhere(v));
        return {
          ...p,
          area: where?.name ?? null,
          areaKnown: where?.existing ?? false,
          already,
          branch: !already && same.length ? (areaNames.get(same[0].area_id) ?? null) : null,
        };
      });

      // The neighbourhoods the town turned up, busiest first: where to look next.
      const tally = new Map<string, number>();
      for (const r of results) if (r.area) tally.set(r.area, (tally.get(r.area) ?? 0) + 1);
      return NextResponse.json({ town: city, results, hoods: [...tally].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })) });
    }

    /* ── add ── */
    const { data: known } = await supabase.from("areas").select("city").ilike("city", said).limit(1);
    const city = (known?.[0] as { city: string } | undefined)?.city || said;
    /*
     * Each under its own neighbourhood, in this town: the one its address
     * gave, else the area searched, else the town itself.
     */
    const resolved = new Map<string, string | null>();
    const areaFor = async (name: string | null) => {
      for (const candidate of [name, body.area, city]) {
        const key = (candidate ?? "").trim();
        if (!key) continue;
        if (!resolved.has(key.toLowerCase())) resolved.set(key.toLowerCase(), (await ensureAreaId(supabase, key, city))?.id ?? null);
        const hit = resolved.get(key.toLowerCase());
        if (hit) return hit;
      }
      return null;
    };

    const { data: clash, error: clashError } = await supabase.from("venues").select("google_place_id").in("google_place_id", body.places.map((p) => p.id));
    if (clashError) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
    const had = new Set((clash ?? []).map((v: { google_place_id: string }) => v.google_place_id));

    const failed: { place: string; error: string }[] = [];
    const rows: ({ google_place_id: string } & Record<string, unknown>)[] = [];
    for (const p of body.places) {
      if (had.has(p.id)) {
        failed.push({ place: p.id, error: "We have it already." });
        continue;
      }
      const areaId = await areaFor(p.area);
      if (!areaId) {
        failed.push({ place: p.id, error: "Its area couldn't be worked out. Type one above and search again." });
        continue;
      }
      rows.push({
        name: p.name,
        area_id: areaId,
        // Left to the admin when Google's type does not map cleanly; a wrong
        // default here quietly puts a bar in the dinner slot.
        type: venueTypeFromPlace(p.primaryType, p.types) ?? "restaurant",
        price_band: bandFromPriceLevel(p.priceLevel) ?? "mid",
        // No price on purpose. Google has no menu, and a venue with no price
        // is withheld from planning rather than treated as free.
        avg_cost_per_person_ghs: 0,
        description: "",
        vibe_tags: [],
        best_for: [],
        reservation_required: false,
        /*
         * On from the start. Switched off is kept for closed places, so the
         * Inactive list reads as exactly that; a venue with no menu yet is
         * still withheld from plans and from Durobot for want of a price, and
         * the Unpriced page is where it waits for one.
         */
        is_active: true,
        lat: p.lat,
        lng: p.lng,
        google_place_id: p.id,
        business_status: "OPERATIONAL",
        price_level: p.priceLevel,
        // Already in the search result; dropping it left "top rated" with
        // ten rated venues out of three hundred.
        place_rating: p.rating,
        place_rating_count: p.ratingCount,
        places_synced_at: new Date().toISOString(),
      });
    }

    // All at once, and one by one only when something in there is refused, to say which.
    const added: { place: string; venue: string }[] = [];
    const insert = async (some: typeof rows) => {
      const { data, error } = await supabase.from("venues").insert(some).select("id, google_place_id");
      for (const v of (data ?? []) as { id: string; google_place_id: string }[]) added.push({ place: v.google_place_id, venue: v.id });
      return error;
    };
    if (rows.length && (await insert(rows))) {
      for (const row of rows) {
        const error = await insert([row]);
        if (error) failed.push({ place: row.google_place_id, error: error.message });
      }
    }
    return NextResponse.json({ added, failed });
  } catch (e) {
    if (e instanceof PlacesNotConfigured) {
      return NextResponse.json({ error: e.message }, { status: 501 });
    }
    console.error("discovery failed", e);
    return NextResponse.json(
      { error: (e as Error).message ?? "Discovery failed." },
      { status: 502 }
    );
  }
}
