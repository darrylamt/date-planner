import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The Featured shelf fills itself every Monday (owner, 27 Dec 2026): ten places on Home, through to Sunday.
 *
 * It was filled by hand, and when a run ended the shelf was simply gone. Now whatever is already on it, paid for or
 * picked in Admin → Featured, stays and counts towards the ten, and the rest are chosen here. The planner still never
 * reads any of this: being on the shelf does not put a place in a plan.
 *
 * Only somewhere worth sending people to: switched on, with a photo and more behind it, a description, Instagram, a
 * phone, hours, a place on the map, and a real menu with its prices. Whoever has never been on the shelf goes first, then
 * whoever was on it longest ago, the best rated of each.
 */
export const SHELF = 10;
const PRICED_AT_LEAST = 15;
/** A spread across the town, and not ten restaurants. Let go of only when there is nobody else left. */
const PER_AREA = 2;
const PER_KIND = 6;

/** Everything is on file, but what the card would show is wrong. Take one out of here once it is put right. */
const NOT_THESE: Record<string, string> = {
  "b87b240c-abf3-4b5d-bb88-92d5515818aa": "The Grillroom: its cover is a hotel bedroom",
  "d6a4b109-6c9e-4414-b4f1-426f013b4c68": "805 Restaurant: its cover is a sign",
  "1eb6f2be-dcf1-4722-8931-35d9efe488bf": "Aria Accra: its cover is a sign",
  "76d2cf14-84f8-4331-8654-f5eef9f3a942": "CEDAR: its description says the menu is unavailable",
  "2f60faea-609a-4343-b044-1d5cd56bbd80": "Tunnel Lounge: a bar with no drinks on file",
};

type Row = { venue_id: string; starts_on: string; ends_on: string; headline: string | null; is_paid: boolean; event_id: string | null; created_by: string | null };
type Place = {
  id: string;
  name: string;
  type: string;
  description: string | null;
  instagram_handle: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  google_maps_url: string | null;
  image_url: string | null;
  gallery_urls: string[] | null;
  business_status: string | null;
  opening_periods: unknown;
  lat: number | null;
  place_rating: number | null;
  place_rating_count: number | null;
  menu_shared_from: string | null;
  areas: { name: string } | null;
};

const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** "Snowman - Osu" and "Snowman (Airport)" are one name on the shelf. */
const brand = (name: string) => name.split(/\s+[-–(]/)[0].trim().toLowerCase();
/** A 5.0 from three people is not better than a 4.8 from eight hundred. */
const rated = (v: Place) => ((v.place_rating ?? 4.35) * (v.place_rating_count ?? 0) + 4.35 * 60) / ((v.place_rating_count ?? 0) + 60);

const whole = (v: Place) =>
  Boolean(
    v.image_url &&
      v.description?.trim() &&
      v.instagram_handle?.trim() &&
      v.google_maps_url &&
      v.lat != null &&
      (v.phone || v.whatsapp_phone) &&
      v.opening_periods &&
      (v.gallery_urls?.length ?? 0) >= 2 &&
      !String(v.business_status ?? "").startsWith("CLOSED") &&
      !NOT_THESE[v.id]
  );

export interface Refill {
  /** Why nothing was added, when nothing was. */
  why?: string;
  on: number;
  added: { venue_id: string; name: string; area: string | null; type: string; headline: string | null; last: string | null }[];
  until: string;
}

/**
 * Run every night, does its work once a week. On any other night it finds this week's already there; a Monday that was
 * missed (the site was down) is made good on the Tuesday. Anything taken off by hand mid-week stays off.
 */
export async function refillFeatured(db: SupabaseClient, opts: { today?: string; dry?: boolean } = {}): Promise<Refill> {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const monday = plusDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const until = plusDays(monday, 6);

  const { data: runs, error } = await db.from("featured_venues").select("venue_id, starts_on, ends_on, headline, is_paid, event_id, created_by").order("ends_on", { ascending: false }).limit(1000);
  if (error) throw new Error(`the shelf could not be read: ${error.message}`);
  const all = (runs ?? []) as Row[];
  const covers = all.filter((r) => r.starts_on <= today && r.ends_on >= today);

  const cols =
    "id, name, type, description, instagram_handle, phone, whatsapp_phone, google_maps_url, image_url, gallery_urls, business_status, opening_periods, lat, place_rating, place_rating_count, menu_shared_from, areas(name)";
  const { data: places, error: e2 } = await db.from("venues").select(cols).eq("is_active", true).not("image_url", "is", null).order("id").limit(1000);
  if (e2) throw new Error(`the venues could not be read: ${e2.message}`);
  const byId = new Map(((places ?? []) as unknown as Place[]).map((v) => [v.id, v]));
  // One switched off since it was featured is not shown, so it leaves its room.
  const live = covers.filter((r) => byId.has(r.venue_id));

  const done = (why: string): Refill => ({ why, on: live.length, added: [], until });
  if (live.length >= SHELF) return done("the shelf is full");
  if (live.length && all.some((r) => r.starts_on >= monday && r.starts_on <= today && !r.is_paid && r.created_by === null && !r.event_id)) return done("this week's are already on it");

  const last = new Map<string, Row>();
  for (const r of all) if (!last.has(r.venue_id)) last.set(r.venue_id, r);
  const queue = [...byId.values()]
    .filter((v) => whole(v) && !live.some((r) => r.venue_id === v.id))
    .sort((a, b) => (last.get(a.id)?.ends_on ?? "").localeCompare(last.get(b.id)?.ends_on ?? "") || rated(b) - rated(a));

  // Counted only when somebody's turn comes, and once.
  const priced = new Map<string, Promise<boolean>>();
  const hasMenu = (v: Place) => {
    const owner = v.menu_shared_from ?? v.id;
    if (!priced.has(owner))
      priced.set(
        owner,
        Promise.resolve(db.from("menu_items").select("id", { count: "exact", head: true }).eq("venue_id", owner).gt("price_ghs", 0)).then(({ count, error: e }) => {
          if (e) throw new Error(`a menu could not be counted: ${e.message}`);
          return (count ?? 0) >= PRICED_AT_LEAST;
        })
      );
    return priced.get(owner)!;
  };

  const shelf = live.map((r) => byId.get(r.venue_id)!);
  const chosen: Place[] = [];
  for (const mixed of [true, false]) {
    for (const v of queue) {
      if (shelf.length + chosen.length >= SHELF) break;
      const there = [...shelf, ...chosen];
      if (chosen.includes(v) || there.some((x) => brand(x.name) === brand(v.name))) continue;
      if (mixed && (there.filter((x) => x.areas?.name === v.areas?.name).length >= PER_AREA || there.filter((x) => x.type === v.type).length >= PER_KIND)) continue;
      if (await hasMenu(v)) chosen.push(v);
    }
  }

  const added = chosen.map((v) => ({
    venue_id: v.id,
    name: v.name,
    area: v.areas?.name ?? null,
    type: v.type,
    // What was said about it last time, if it was about the place and not a night there. Without one the card uses its description.
    headline: all.find((r) => r.venue_id === v.id && !r.event_id && r.headline?.trim())?.headline ?? null,
    last: last.get(v.id)?.ends_on ?? null,
  }));
  if (added.length && !opts.dry) {
    const { error: e3 } = await db
      .from("featured_venues")
      // After anything put there by hand, which starts from nought.
      .insert(added.map(({ venue_id, headline }, i) => ({ venue_id, headline, starts_on: today, ends_on: until, is_paid: false, sort: 100 + i })));
    if (e3) throw new Error(`the shelf could not be filled: ${e3.message}`);
  }
  return { ...(added.length ? null : { why: "nobody else has everything on file" }), on: live.length, added, until };
}
