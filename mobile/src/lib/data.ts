import { supabase } from "./supabase";
import { WELLNESS_KINDS, WELLNESS_TREATMENT_MIN_GHS, treatmentMatches, type WellnessKind } from "./planConstants";
import { randomSlug } from "./format";
import type { Area, Itinerary, MenuItem, PlanInputs, SavedPlan } from "./types";

/**
 * Catalog reads and user writes go straight to Supabase, RLS already scopes
 * them exactly as the web API routes did (catalog is public-read; plans are
 * owner-only; reservations are public-insert). Only the two Anthropic-backed
 * routes need the web server, and those live in api.ts.
 */

const API = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export async function fetchAreas(): Promise<Area[]> {
  /*
   * Only areas with something a plan can use: at least one venue with a
   * price, free to visit, or with a door price. The server works it out,
   * because it needs every menu to know, and the phone should not download
   * those to draw a list of names. Any failure falls back to the rule below.
   */
  if (API) {
    try {
      const res = await fetch(`${API}/api/areas`);
      if (res.ok) {
        const json = (await res.json()) as { areas?: Area[] };
        if (json.areas?.length) return json.areas;
      }
    } catch {
      /* Offline or the server is down: the older rule below. */
    }
  }

  const { data, error } = await supabase
    .from("areas")
    .select("id, name, city")
    .order("name");
  if (error) throw error;
  const areas = (data ?? []) as Area[];

  /*
   * Only the areas something live is in.
   *
   * An area with nothing active in it can only produce "we could not plan
   * that", and after the 24 Sep clean-up several did: Kumasi and Kokrobite
   * both had every venue taken off the catalogue for want of a menu. Offering
   * them would be offering a dead end, and a city whose areas are all empty
   * should not appear in the city picker either.
   *
   * Filtering is a courtesy, so any doubt returns the whole list. That
   * includes a result that hits PostgREST's 1,000-row cap, where the missing
   * rows could be the only live venue in some area.
   */
  const { data: live, error: liveError } = await supabase
    .from("venues")
    .select("area_id")
    .eq("is_active", true);
  if (liveError || !live || live.length >= 1000) return areas;
  const used = new Set((live as { area_id: string }[]).map((v) => v.area_id));
  return areas.filter((a) => used.has(a.id));
}

/**
 * The least a spa visit costs one person, or null when there is no spa to go
 * to.
 *
 * Null also covers a database without 0055, where "wellness" is not a venue
 * type yet and the query is refused: the spa option simply does not appear,
 * which is right, because there is nothing it could book.
 */
export type WellnessFloors = Partial<Record<WellnessKind, number>>;

/**
 * The cheapest real treatment of each kind, per person.
 *
 * Per kind because the kinds cost different amounts: a manicure floor would
 * tell somebody a massage fits a budget it does not. A kind with no line at
 * or above the treatment minimum is absent, and the questionnaire does not
 * offer it.
 */
export async function fetchWellnessFloor(): Promise<WellnessFloors | null> {
  const { data: spas, error } = await supabase
    .from("venues")
    .select("id")
    .eq("type", "wellness")
    .eq("is_active", true);
  if (error || !spas?.length) return null;
  const { data: items } = await supabase
    .from("menu_items")
    .select("name, price_ghs")
    .in("venue_id", (spas as { id: string }[]).map((s) => s.id))
    .gte("price_ghs", WELLNESS_TREATMENT_MIN_GHS);
  const rows = (items ?? []) as { name: string; price_ghs: number }[];
  const floors: WellnessFloors = {};
  for (const { id } of WELLNESS_KINDS) {
    const prices = rows.filter((r) => treatmentMatches(id, r.name)).map((r) => Number(r.price_ghs)).filter((n) => n > 0);
    if (prices.length) floors[id] = Math.min(...prices);
  }
  return Object.keys(floors).length ? floors : null;
}

/**
 * The kitchens this catalogue actually has, commonest first.
 *
 * Derived rather than listed, because a hardcoded menu of cuisines is a
 * promise the catalogue has to keep: offering Thai to somebody when no venue
 * serves it produces an evening that ignores the one thing they asked for,
 * and they have no way to tell that from the planner being bad at its job.
 *
 * Cheap enough to do on the questionnaire's behalf -- one column over 194
 * rows -- and it stays right on its own as the catalogue grows.
 */
export async function fetchCuisines(): Promise<{ id: string; label: string }[]> {
  const { data, error } = await supabase
    .from("venues")
    .select("cuisines")
    .eq("is_active", true);
  if (error) return [];

  const counts = new Map<string, number>();
  for (const row of (data ?? []) as { cuisines: string[] | null }[]) {
    for (const c of row.cuisines ?? []) {
      const key = c.trim().toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  /*
   * Two venues minimum. One venue is not a choice -- picking it either lands
   * you there or, on the night it is closed, silently does nothing, and the
   * second outcome is indistinguishable from the question being ignored.
   */
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => ({ id, label: id.replace(/\b\w/g, (ch) => ch.toUpperCase()) }));
}

export async function fetchVenueContact(venueId: string): Promise<{
  phone: string | null;
  /**
   * The number that takes WhatsApp bookings, when the venue has one.
   *
   * Null is the common case and is not the same as having no phone. Most of
   * these numbers are lines somebody answers, and a booking sent into a
   * WhatsApp account that does not exist fails without telling anybody, which
   * is the worst way for a table to go unbooked.
   */
  whatsapp_phone: string | null;
  /**
   * Where they actually take bookings, when they take them online.
   *
   * Preferred over both numbers, because it is the channel the venue chose
   * for itself: a place with a booking system does not want a WhatsApp
   * message about a table it cannot see in that system.
   */
  booking_url: string | null;
  instagram_handle: string | null;
  reservation_required: boolean;
} | null> {
  const { data } = await supabase
    .from("venues")
    .select("phone, whatsapp_phone, booking_url, instagram_handle, reservation_required")
    .eq("id", venueId)
    .maybeSingle();
  return data ?? null;
}

/**
 * The menu for a stop, through the share if it borrows one.
 *
 * This queried menu_items by the requested id alone, so every branch priced
 * from another row came back empty and the sheet said "no menu on file for
 * this spot yet". Eight active venues were in that state: four Honeysuckles,
 * three Flicks & Licks and Arcadia West Hills, each of them a venue whose
 * menu we hold in full, one row over. The web route was fixed the same way.
 *
 * One level only, enforced by a trigger in 0024, so this is a lookup rather
 * than a walk.
 */
export async function fetchMenu(venueId: string): Promise<MenuItem[]> {
  const { data: venue } = await supabase
    .from("venues")
    .select("menu_shared_from")
    .eq("id", venueId)
    .maybeSingle();

  const owner = (venue as { menu_shared_from?: string | null } | null)?.menu_shared_from || venueId;

  /*
   * Every column, because the item sheet shows them all: duration, players,
   * age, when it is on sale, the picture. "*" is safe here where it is not on
   * venues: menu_items has a table-wide grant, and it keeps working on a
   * database that has not run a newer migration yet.
   *
   * The branch's own dishes too. A branch can list something only its kitchen
   * does, written on its own row, and reading only the owner's list hid it.
   */
  const { data } = await supabase
    .from("menu_items")
    .select("*")
    .in("venue_id", owner === venueId ? [venueId] : [owner, venueId])
    .order("category")
    .order("name");
  return (data ?? []) as MenuItem[];
}

export class SignInRequiredError extends Error {
  constructor() {
    super("sign_in_required");
    this.name = "SignInRequiredError";
  }
}

/**
 * Who took the cover photo, for a free-licensed one (0105): CC BY and CC BY-SA
 * pictures may be shown only with this line. Null when there is none, and
 * before 0105 has run, when the column is not there to read.
 */
export async function fetchPhotoCredit(venueId: string): Promise<string | null> {
  const { data, error } = await supabase.from("venues").select("image_credit").eq("id", venueId).maybeSingle();
  if (error) return null;
  return (data as { image_credit?: string | null } | null)?.image_credit ?? null;
}

/** Save a plan for the signed-in user; returns the share slug. */
export async function savePlan(inputs: PlanInputs, itinerary: Itinerary): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new SignInRequiredError();

  /*
   * Never the phone's position. A "near me" plan carries it in its inputs to
   * be planned, and saving those inputs as they were would keep a location
   * on the account, which the privacy policy and the App Privacy answers
   * both say does not happen. The plan keeps "near you" as its area and the
   * reach, which is all it needs to be read again; the point is dropped.
   */
  const { near: _dropped, ...kept } = inputs;
  const { data, error } = await supabase
    .from("plans")
    .insert({
      user_id: user.id,
      share_slug: randomSlug(),
      inputs: kept,
      itinerary,
      total_budget_ghs: inputs.budget,
      estimated_total_ghs: itinerary.est_total_ghs,
    })
    .select("share_slug")
    .single();

  if (error) throw error;
  widgetsChanged();
  // Weekend ideas, asked once, now the app has just been useful (nudges.ts); after the save sheet has settled.
  setTimeout(() => {
    try {
      void (require("./nudges") as typeof import("./nudges")).askForNudgesOnce();
    } catch {
      // Asked another time.
    }
  }, 1500);
  return data.share_slug as string;
}

/*
 * The home screen widget shows the next saved plan, so anything that adds,
 * changes or removes one tells it. Required lazily: widgets.ts reads plans
 * through this file, and the two must not import each other at load.
 */
function widgetsChanged() {
  setTimeout(() => {
    try {
      void (require("./widgets") as typeof import("./widgets")).refreshWidgets();
    } catch {
      // A widget that is not there is not a failure to save.
    }
  }, 0);
}

export async function listPlans(): Promise<SavedPlan[]> {
  const { data, error } = await supabase
    .from("plans")
    .select(
      "id, user_id, share_slug, inputs, itinerary, total_budget_ghs, estimated_total_ghs, planner_note, created_at"
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as SavedPlan[];
}

/**
 * Attach or change the note shown on a shared plan.
 *
 * Separate from savePlan because the note is usually written after the fact,
 * at the moment of sending it to someone, rather than while planning.
 */
/**
 * One saved plan, by the slug its share link uses.
 *
 * Read on the user's own session, so RLS decides: "plans: own read" matches
 * auth.uid() to user_id, and a slug belonging to somebody else comes back
 * empty rather than readable. The shared web page reads the same row through
 * the service role, which is why that one works signed out and this does not.
 */
export async function fetchPlan(slug: string): Promise<SavedPlan | null> {
  const { data, error } = await supabase
    .from("plans")
    .select(
      "id, user_id, share_slug, inputs, itinerary, total_budget_ghs, estimated_total_ghs, planner_note, created_at"
    )
    .eq("share_slug", slug)
    .maybeSingle();
  if (error) throw error;
  return (data as SavedPlan | null) ?? null;
}

/**
 * Write back an itinerary that was changed after it was saved.
 *
 * Changing an order on a saved plan used to be a change that lived until the
 * screen closed. Needed migration 0039: plans had read, insert and delete
 * policies and no update policy at all, so every write was refused by RLS and
 * reported as a success, because PostgREST calls an update that matched no
 * rows a success.
 */
export async function updateSavedItinerary(
  slug: string,
  itinerary: Itinerary
): Promise<boolean> {
  const { error } = await supabase
    .from("plans")
    .update({
      itinerary,
      // Kept in step with the itinerary it describes. The saved list shows
      // this figure, so leaving it behind makes the list disagree with the
      // plan it is listing.
      estimated_total_ghs: Math.round(Number(itinerary.est_total_ghs)),
    })
    .eq("share_slug", slug);
  if (!error) widgetsChanged();
  return !error;
}

/** What somebody a plan was sent to answered on its page (0107): "I'm in" or "Can't make it". */
export interface PlanResponse {
  answer: "in" | "cant";
  name: string | null;
  note: string | null;
  updated_at: string;
}

/**
 * The answers to one of your own plans, newest first. Only the planner can
 * read them (0107's policy). Empty before 0107 has run, or when nobody has
 * answered: either way there is nothing to show.
 */
/**
 * Every answer to every one of your plans, by share slug, newest first: for
 * the Plans list, so "Ama is in" shows without opening each plan (owner,
 * 13 Nov 2026). Empty when nobody has answered.
 */
export async function fetchMyPlanAnswers(): Promise<Map<string, PlanResponse[]>> {
  const out = new Map<string, PlanResponse[]>();
  try {
    const { data, error } = await supabase
      .from("plan_responses")
      .select("answer, name, note, updated_at, plans!inner(share_slug)")
      .order("updated_at", { ascending: false })
      .limit(300);
    if (error || !data) return out;
    for (const r of data as unknown as (PlanResponse & { plans: { share_slug: string } })[]) {
      const slug = r.plans.share_slug;
      out.set(slug, [...(out.get(slug) ?? []), { answer: r.answer, name: r.name, note: r.note, updated_at: r.updated_at }]);
    }
  } catch {
    /* nothing to show */
  }
  return out;
}

export async function fetchPlanResponses(slug: string): Promise<PlanResponse[]> {
  try {
    const { data, error } = await supabase
      .from("plan_responses")
      .select("answer, name, note, updated_at, plans!inner(share_slug)")
      .eq("plans.share_slug", slug)
      .order("updated_at", { ascending: false })
      .limit(20);
    if (error || !data) return [];
    return (data as unknown as PlanResponse[]).map((r) => ({ answer: r.answer, name: r.name, note: r.note, updated_at: r.updated_at }));
  } catch {
    return [];
  }
}

export async function setPlannerNote(slug: string, note: string): Promise<boolean> {
  const trimmed = note.trim().slice(0, 400);
  const { error } = await supabase
    .from("plans")
    // Blank clears it, so the card goes back to having no note block at all
    // rather than an empty one.
    .update({ planner_note: trimmed || null })
    .eq("share_slug", slug);
  return !error;
}

/**
 * Surprise mode (0112, Pro): the shared page shows the first stop only, and
 * each later one when it is time to leave for it. False when the column is
 * not there yet, so the app can ship before the migration.
 */
export async function fetchSurprise(slug: string): Promise<boolean> {
  const { data, error } = await supabase.from("plans").select("surprise").eq("share_slug", slug).maybeSingle();
  if (error) return false;
  return Boolean((data as { surprise?: boolean } | null)?.surprise);
}

export async function setSurprise(slug: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from("plans").update({ surprise: on }).eq("share_slug", slug);
  return !error;
}

export async function deletePlan(id: string): Promise<void> {
  const { error } = await supabase.from("plans").delete().eq("id", id);
  if (error) throw error;
  widgetsChanged();
}

/**
 * Log a reservation request. Delivery to the venue is a WhatsApp handoff on
 * the client; this row is the system of record the admin portal reads.
 */
export async function createReservation(input: {
  venueId: string;
  venueName: string;
  planSlug: string | null;
  partySize: number;
  date: string;
  arrivalTime: string;
  guestName: string;
}): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("reservation_requests").insert({
    venue_id: input.venueId,
    venue_name: input.venueName,
    user_id: user?.id ?? null,
    plan_slug: input.planSlug,
    party_size: input.partySize,
    reservation_date: input.date,
    arrival_time: input.arrivalTime,
    guest_name: input.guestName || null,
    status: "requested",
    channel: "whatsapp",
  });

  if (error) throw error;
}

/**
 * A venue on the home screen's featured shelf.
 *
 * Flattened from the join, because the row is one card and a caller that has
 * to reach through `venues.areas.name` to render a subtitle is a caller that
 * will forget the null check on the day a venue has no area.
 */
export interface FeaturedVenue {
  id: string;
  venue_id: string;
  headline: string | null;
  is_paid: boolean;
  name: string;
  description: string | null;
  image_url: string | null;
  instagram_handle: string | null;
  area: string | null;
  /** Set when the slot is for an event at the venue (0104): the card opens the event. */
  event_id: string | null;
}

/**
 * What is featured today.
 *
 * Today rather than "this week": a run can start on a Thursday because that is
 * when the venue's event is, and asking for a calendar week would miss it. The
 * window is filtered in the query so the phone is never sent rows it would
 * throw away.
 *
 * Deliberately not read by the planner. A stop is chosen on fit alone, and the
 * moment a venue can buy its way into an itinerary the itinerary stops being
 * an answer.
 */
export async function fetchFeatured(): Promise<FeaturedVenue[]> {
  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("featured_venues")
    .select(
      "id, venue_id, event_id, headline, is_paid, sort, venues(name, description, image_url, instagram_handle, is_active, areas(name)), events(title, image_url, is_active)"
    )
    .lte("starts_on", today)
    .gte("ends_on", today)
    .order("sort");

  if (error) throw error;

  return (data ?? [])
    .map((row: Record<string, unknown>) => {
      const v = row.venues as
        | {
            name: string;
            description: string | null;
            image_url: string | null;
            instagram_handle: string | null;
            is_active: boolean;
            areas: { name: string } | null;
          }
        | null;
      if (!v) return null;
      // A venue that has hidden itself, or been deactivated, must not keep
      // appearing on the home screen because a run was booked before it did.
      if (v.is_active === false) return null;
      // A slot for an event at the venue (0104): its title and poster on the card; the tap still opens the venue.
      const e = row.events as { title: string; image_url: string | null; is_active: boolean } | null;
      const ev = e && e.is_active !== false ? e : null;
      return {
        id: row.id as string,
        venue_id: row.venue_id as string,
        headline: (row.headline as string | null) ?? null,
        is_paid: Boolean(row.is_paid),
        name: ev?.title ?? v.name,
        description: v.description,
        image_url: ev?.image_url ?? v.image_url,
        instagram_handle: v.instagram_handle,
        area: v.areas?.name ?? null,
        event_id: ev ? ((row.event_id as string | null) ?? null) : null,
      };
    })
    .filter((r): r is FeaturedVenue => r !== null);
}

/**
 * Whether a venue is on the Featured shelf today.
 *
 * A featured venue's page opens in full for everybody: somebody who tapped
 * its card on the home screen should land on the place, not on a paywall,
 * least of all when the venue paid to be there. False on any failure, which
 * only means the page falls back to the ordinary rule.
 */
export async function isFeaturedToday(venueId: string): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("featured_venues")
    .select("id")
    .eq("venue_id", venueId)
    .lte("starts_on", today)
    .gte("ends_on", today)
    .limit(1);
  if (error) return false;
  return Boolean(data?.length);
}

/* ── venues, for the Venues tab ──────────────────────────────────────── */

/** One row of the Venues list: enough to recognise a place and choose it. */
export interface VenueListing {
  id: string;
  name: string;
  type: string;
  area: string | null;
  city: string | null;
  image_url: string | null;
  price_band: string | null;
  avg_cost_per_person_ghs: number | null;
  cuisines: string[];
  vibe_tags: string[];
  /** Where it is, for the nearest first, and what Google's visitors give it, for the best first (27 Dec 2026). */
  lat: number | null;
  lng: number | null;
  place_rating: number | null;
  place_rating_count: number | null;
}

/**
 * Every live venue, once, filtered on the phone.
 *
 * Six hundred rows of a dozen short columns, 44 KB on the wire, is smaller
 * than one photo, and holding them all means search answers on each keystroke
 * rather than after a round trip. Named columns, never "*": the venues grant
 * is column by column and Postgres refuses a star outright. In pages, because
 * the server stops at a thousand rows and does not say so.
 */
export async function listVenues(): Promise<VenueListing[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("venues")
      .select(
        "id, name, type, image_url, price_band, avg_cost_per_person_ghs, cuisines, vibe_tags, lat, lng, place_rating, place_rating_count, areas(name, city)"
      )
      .eq("is_active", true)
      .order("name")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  return rows.map((v) => {
    const area = v.areas as { name: string; city: string | null } | null;
    return {
      id: v.id as string,
      name: v.name as string,
      type: v.type as string,
      area: area?.name ?? null,
      city: area?.city ?? null,
      image_url: (v.image_url as string | null) ?? null,
      price_band: (v.price_band as string | null) ?? null,
      avg_cost_per_person_ghs: (v.avg_cost_per_person_ghs as number | null) ?? null,
      cuisines: (v.cuisines as string[] | null) ?? [],
      vibe_tags: (v.vibe_tags as string[] | null) ?? [],
      lat: v.lat == null ? null : Number(v.lat),
      lng: v.lng == null ? null : Number(v.lng),
      place_rating: v.place_rating == null ? null : Number(v.place_rating),
      place_rating_count: v.place_rating_count == null ? null : Number(v.place_rating_count),
    };
  });
}

/** Everything a venue page shows. */
export interface VenueDetail extends VenueListing {
  description: string | null;
  best_for: string[];
  dress_code: string | null;
  gallery_urls: string[];
  instagram_handle: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  booking_url: string | null;
  google_maps_url: string | null;
  lat: number | null;
  lng: number | null;
  opening_hours_text: string[] | null;
  place_rating: number | null;
  place_rating_count: number | null;
  reservation_required: boolean;
  min_party_size: number | null;
  max_party_size: number | null;
  has_vegetarian_options: boolean | null;
  /** What the venue adds to the bill, as recorded from its menu. Null is not recorded. */
  service_charge_pct: number | null;
  tax_added_pct: number | null;
  /** Usual entry per person (0075). Null is not recorded, 0 is free entry. */
  entry_fee_ghs: number | null;
}

export async function fetchVenue(id: string): Promise<VenueDetail | null> {
  const { data, error } = await supabase
    .from("venues")
    .select(
      "id, name, type, image_url, price_band, avg_cost_per_person_ghs, cuisines, vibe_tags, description, best_for, dress_code, gallery_urls, instagram_handle, phone, whatsapp_phone, booking_url, google_maps_url, lat, lng, opening_hours_text, place_rating, place_rating_count, reservation_required, min_party_size, max_party_size, has_vegetarian_options, service_charge_pct, tax_added_pct, entry_fee_ghs, areas(name, city)"
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const v = data as Record<string, unknown>;
  const area = v.areas as { name: string; city: string | null } | null;
  return {
    id: v.id as string,
    name: v.name as string,
    type: v.type as string,
    area: area?.name ?? null,
    city: area?.city ?? null,
    image_url: (v.image_url as string | null) ?? null,
    price_band: (v.price_band as string | null) ?? null,
    avg_cost_per_person_ghs: (v.avg_cost_per_person_ghs as number | null) ?? null,
    cuisines: (v.cuisines as string[] | null) ?? [],
    vibe_tags: (v.vibe_tags as string[] | null) ?? [],
    description: (v.description as string | null) ?? null,
    best_for: (v.best_for as string[] | null) ?? [],
    dress_code: (v.dress_code as string | null) ?? null,
    gallery_urls: (v.gallery_urls as string[] | null) ?? [],
    instagram_handle: (v.instagram_handle as string | null) ?? null,
    phone: (v.phone as string | null) ?? null,
    whatsapp_phone: (v.whatsapp_phone as string | null) ?? null,
    booking_url: (v.booking_url as string | null) ?? null,
    google_maps_url: (v.google_maps_url as string | null) ?? null,
    lat: v.lat == null ? null : Number(v.lat),
    lng: v.lng == null ? null : Number(v.lng),
    opening_hours_text: (v.opening_hours_text as string[] | null) ?? null,
    place_rating: (v.place_rating as number | null) ?? null,
    place_rating_count: (v.place_rating_count as number | null) ?? null,
    reservation_required: Boolean(v.reservation_required),
    min_party_size: (v.min_party_size as number | null) ?? null,
    max_party_size: (v.max_party_size as number | null) ?? null,
    has_vegetarian_options: (v.has_vegetarian_options as boolean | null) ?? null,
    service_charge_pct: v.service_charge_pct == null ? null : Number(v.service_charge_pct),
    tax_added_pct: v.tax_added_pct == null ? null : Number(v.tax_added_pct),
    entry_fee_ghs: v.entry_fee_ghs == null ? null : Number(v.entry_fee_ghs),
  };
}

/* ── recommendations ─────────────────────────────────────────────────── */

/**
 * Which of these items this account has recommended.
 *
 * Empty for somebody signed out or account-less, and on a database without
 * migration 0063, because a missing table is "nothing recommended yet" to a
 * screen, not an error.
 */
export async function fetchMyRecommendations(itemIds: string[]): Promise<Map<string, boolean>> {
  if (!itemIds.length) return new Map();
  const { data, error } = await supabase
    .from("menu_item_recommendations")
    .select("*")
    .in("menu_item_id", itemIds.slice(0, 500));
  if (error) return new Map();
  // Item -> whether it counts publicly. Before 0064 every row counted.
  return new Map(
    (data ?? []).map((r: { menu_item_id: string; counted?: boolean }) => [r.menu_item_id, r.counted ?? true])
  );
}

/**
 * Recommend an item, or take it back.
 *
 * "account" when there is no real account to recommend with: the database
 * refuses account-less sessions, so a count cannot be run up by making a new
 * one per tap.
 */
export async function setRecommendation(
  itemId: string,
  venueId: string,
  on: boolean
): Promise<"counted" | "favourite" | "removed" | "account" | "error"> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return "account";
  if (!on) {
    const { error } = await supabase
      .from("menu_item_recommendations")
      .delete()
      .eq("user_id", user.id)
      .eq("menu_item_id", itemId);
    return error ? "error" : "removed";
  }
  /*
   * The database decides whether it counts (0064): a saved plan or a table
   * request here, dated today or earlier, from an account over a day old. The
   * answer comes back so the app can say which it was.
   */
  const { data, error } = await supabase
    .from("menu_item_recommendations")
    .insert({ user_id: user.id, menu_item_id: itemId, venue_id: venueId })
    .select("*")
    .single();
  // A second tap racing the first is already the state it asked for.
  if (error) return error.code === "23505" ? "counted" : "error";
  return (data as { counted?: boolean }).counted === false ? "favourite" : "counted";
}
