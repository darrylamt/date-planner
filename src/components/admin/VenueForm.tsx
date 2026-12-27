"use client";

import { useRouter } from "next/navigation";
import { OCCASIONS } from "@/lib/planConstants";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DAY_NAMES as SCHEDULE_DAYS } from "@/lib/schedules";
import { Toast } from "@/components/Toast";
import { PlacesLookup } from "@/components/admin/PlacesLookup";
import { bandFromPriceLevel, cityOf, matchArea, neighbourhoodOf, venueTypeFromPlace } from "@/lib/places";
import type { AreaForMatch, AreaMatch, PlaceDetails } from "@/lib/places";
import { AdminIcon } from "./AdminIcon";
import { Field, FieldGroup } from "./Field";
import { HoursEditor } from "./HoursEditor";
import { SaveBar } from "./SaveBar";
import { cameFrom, useUnsaved } from "./adminLive";
import { ensureAreaId } from "@/lib/areas";
import { VENUE_VIBE_TAGS } from "@/lib/catalog";
import type { VenueDraft } from "@/lib/catalog";
import type { Area, Audience, Venue, VenueSchedule } from "@/lib/types";

const TYPES = ["restaurant", "activity", "lounge", "outdoor", "cafe", "dessert"] as const;
const BANDS = ["budget", "mid", "premium"] as const;
// From the catalogue vocabulary, so the checkboxes here cannot fall behind the
// tags the planner knows how to match. This list was missing chill, which 8
// venues already carried, and all six of the tags the plan flow's Beach,
// Dancing, Sporty, Outdoorsy, Artsy and Foodie chips look for.
const VIBES = [...VENUE_VIBE_TAGS];
/*
 * Every occasion the app plans, by the name people pick it by, plus the
 * casual hangout tag 89 venues already carry.
 *
 * This was five tags, all but one about couples, and the planner only gives a
 * venue its occasion bonus when best_for holds that exact occasion. So a
 * birthday, a family day or a business meeting could never find a venue
 * marked for it, and every tagging decision was "is this a date spot or
 * not", which is how the Honeysuckle ended up tagged for first dates.
 */
const BEST_FOR: { id: string; label: string }[] = [
  ...OCCASIONS.map((o) => ({ id: o.id, label: o.title })),
  { id: "casual_hangout", label: "Casual hangout" },
];
interface EditableSchedule {
  _tmpId: string;
  _deleted?: boolean;
  id?: string;
  weekday: number;
  /** "19:00", so the input and the eye agree. Minutes on the way to the database. */
  starts: string;
  ends: string;
  title: string;
  cover_ghs: number | "";
  notes: string;
  audience: Audience;
}

function clockOf(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function minutesOf(clock: string): number {
  const [h, m] = clock.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function VenueForm({
  areas,
  areaCentres,
  venue,
  schedules,
  menuOwners = [],
}: {
  areas: Area[];
  /** Areas with a centre derived from the venues already in them. */
  areaCentres: AreaForMatch[];
  venue: Venue | null;
  /** Weekly fixtures: karaoke on Thursdays, a band on Fridays. */
  schedules: VenueSchedule[];
  /**
   * Venues this one could borrow a menu from: active, and not borrowing one
   * themselves. Empty on a form that was rendered before this existed.
   */
  menuOwners?: { id: string; name: string; area: string }[];
}) {
  const router = useRouter();
  const supabase = createClient();

  const [v, setV] = useState({
    name: venue?.name ?? "",
    type: venue?.type ?? "restaurant",
    area_id: venue?.area_id ?? areas[0]?.id ?? "",
    vibe_tags: venue?.vibe_tags ?? [],
    dress_code: venue?.dress_code ?? "",
    price_band: venue?.price_band ?? "mid",
    avg_cost_per_person_ghs: venue ? Number(venue.avg_cost_per_person_ghs) : 100,
    description: venue?.description ?? "",
    best_for: venue?.best_for ?? [],
    reservation_required: venue?.reservation_required ?? false,
    instagram_handle: venue?.instagram_handle ?? "",
    phone: venue?.phone ?? "",
    whatsapp_phone: venue?.whatsapp_phone ?? "",
    booking_url: venue?.booking_url ?? "",
    google_maps_url: venue?.google_maps_url ?? "",
    is_active: venue?.is_active ?? true,
    /*
     * Which venue this one borrows its menu from, or "" for none.
     *
     * The column has existed since 0024 and five Honeysuckle branches already
     * use it, but nothing in the admin could ever set it: it was written once
     * by a migration and has been unreachable since, so every branch added
     * afterwards got its own duplicate copy of the same menu or no menu at
     * all.
     */
    menu_shared_from: venue?.menu_shared_from ?? "",
    is_free: venue?.is_free ?? false,
    cuisines: (venue?.cuisines ?? []).join(", "),
    // Three-valued in the database and three-valued here: "" is nobody has
    // asked, which is not the same as "no".
    has_vegetarian_options:
      venue?.has_vegetarian_options === true
        ? "yes"
        : venue?.has_vegetarian_options === false
          ? "no"
          : "",
    dietary_source: venue?.dietary_source ?? "",
    price_source: venue?.price_source ?? "menu",
    price_spread: venue?.price_spread != null ? String(venue.price_spread) : "0.3",
    pricing_mode: venue?.pricing_mode ?? "per_person",
    unit_price_ghs: venue?.unit_price_ghs != null ? String(venue.unit_price_ghs) : "",
    min_party_size: venue?.min_party_size ?? 1,
    max_party_size: venue?.max_party_size != null ? String(venue.max_party_size) : "",
    google_place_id: venue?.google_place_id ?? "",
    business_status: venue?.business_status ?? "",
    price_level: venue?.price_level ?? "",
    lat: venue?.lat != null ? String(venue.lat) : "",
    lng: venue?.lng != null ? String(venue.lng) : "",
    minimum_spend_ghs:
      venue?.minimum_spend_ghs != null ? String(venue.minimum_spend_ghs) : "",
    service_charge_pct: venue?.service_charge_pct != null ? String(venue.service_charge_pct) : "",
    tax_added_pct: venue?.tax_added_pct != null ? String(venue.tax_added_pct) : "",
    charges_note: venue?.charges_note ?? "",
    // 0075. "" is not recorded, which is not free entry.
    entry_fee_ghs: venue?.entry_fee_ghs != null ? String(venue.entry_fee_ghs) : "",
    // "" is "not recorded", which is deliberately not the same as "both".
    cuisine: venue?.cuisine ?? "",
  });

  /*
   * Opening hours come from Google and are not hand-edited here, so they live
   * beside the form state rather than in it. Shown, never typed.
   */
  const [hours, setHours] = useState<{
    periods: unknown;
    text: string[] | null;
  }>({
    periods: venue?.opening_periods ?? null,
    text: venue?.opening_hours_text ?? null,
  });

  /** What the area field was filled from, so the form can say rather than just fill. */
  const [areaNote, setAreaNote] = useState<string | null>(null);
  const [areaOptions, setAreaOptions] = useState<{ id: string; name: string; metres: number }[]>([]);
  const [newAreaName, setNewAreaName] = useState<string | null>(null);

  /*
   * Weekly fixtures, edited like the menu: rows carry a temporary id until
   * they are saved, and a deleted flag rather than vanishing, so one save can
   * work out what to insert, update and remove.
   */
  const [fixtures, setFixtures] = useState<EditableSchedule[]>(
    schedules.map((f) => ({
      _tmpId: f.id,
      id: f.id,
      weekday: f.weekday,
      starts: clockOf(f.starts_minute),
      ends: clockOf(f.ends_minute),
      title: f.title,
      cover_ghs: f.cover_ghs ?? "",
      notes: f.notes ?? "",
      audience: f.audience ?? "everyone",
    }))
  );
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** A better main picture, when Gemini found one among its photos and it was chosen. */
  const [cover, setCover] = useState<string | null>(null);
  /** Gemini's read of this venue's photos and menu (venueSuggest.ts), shown under its button. */
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<{
    reasons: string;
    photos: { url: string; verdict: string; note: string }[];
    bestPhoto: string | null;
    model: string;
  } | null>(null);

  /*
   * Fill the listing from the venue's own photos and menu. Through applyDraft,
   * the same path the old research used, so only what came back is changed;
   * cuisines join what is there rather than replacing it. Nothing is saved.
   */
  async function suggestWithGemini() {
    if (!venue?.id) return;
    setSuggesting(true);
    setSuggestion(null);
    try {
      const res = await fetch("/api/admin/venue-suggest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ venueId: venue.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.draft) {
        setToast(json.error ?? "Gemini didn't answer. Try again.");
        return;
      }
      await applyDraft(json.draft as VenueDraft);
      const cuisines = json.cuisines as string[];
      if (cuisines.length) {
        setV((cur) => ({
          ...cur,
          cuisines: [...new Set([...cur.cuisines.split(",").map((c) => c.trim()).filter(Boolean), ...cuisines])].join(", "),
        }));
      }
      setSuggestion({ reasons: json.reasons, photos: json.photos, bestPhoto: json.bestPhoto, model: json.model });
      setToast("Suggested from its photos and menu. Check it before saving.");
    } finally {
      setSuggesting(false);
    }
  }
  const [error, setError] = useState<string | null>(null);

  // Leaving with something typed and not saved asks first.
  const typed = JSON.stringify([v, hours.periods, fixtures, cover]);
  const [before, setBefore] = useState(typed);
  useUnsaved(typed !== before);
  const saved = () => setBefore(typed);

  const toggle = (list: string[], val: string) =>
    list.includes(val) ? list.filter((x) => x !== val) : [...list, val];

  async function save() {
    setBusy(true);
    setError(null);
    try {
      /*
       * Phone is the one field a venue edit may not write, and this payload
       * was writing it twice over.
       *
       * `phone` rode in on the spread below, and the pending trio was reset on
       * every save, so the gate came undone in two directions. Saving a venue
       * whose number was already live re-proposed that same number and dropped
       * it back into the review queue: 20 venues in the catalogue were sitting
       * with an approved number and a digit-identical "pending" copy of it,
       * every one stamped "admin edit, unreviewed", which is what "I approved
       * it and it came back" actually was. And a venue still awaiting review
       * has phone = null, so the box renders empty, and saving it wrote
       * phone = '' with phone_status = 'none', destroying the proposal with
       * nothing to show it had ever been made.
       *
       * So the approved column is never written from here, and a proposal is
       * recorded only when the box holds a number that differs from the one
       * already approved. An unchanged box is not an edit. Clearing the box is
       * not a withdrawal either, because withdrawing a live number is what the
       * Withdraw button on Phone review is for, and doing half of it here
       * would leave the number dialable with no proposal left to review.
       */
      const { phone: typedPhone, ...fields } = v;
      const digitsOf = (n: string | null | undefined) => (n ?? "").replace(/\D/g, "");
      const typed = typedPhone.trim();
      const proposesNewNumber = typed !== "" && digitsOf(typed) !== digitsOf(venue?.phone);

      const payload: Record<string, unknown> = {
        ...fields,
        // The check constraint refuses a free venue that also carries a
        // price, so the flag wins and the figure is zeroed rather than
        // failing the save with a database error nobody can act on.
        avg_cost_per_person_ghs: v.is_free ? 0 : v.avg_cost_per_person_ghs,
        pricing_mode: v.pricing_mode,
        // Null rather than 0: "no unit price" and "costs nothing" are
        // different claims, and the constraint checks for the first.
        unit_price_ghs:
          v.pricing_mode === "per_person" || v.unit_price_ghs === ""
            ? null
            : Number(v.unit_price_ghs),
        /*
         * Comma-separated in the box, an array in the column. Lower-cased on
         * the way in so "Korean" and "korean" are the same kitchen: the search
         * matches on these strings and two spellings would be two cuisines.
         */
        cuisines: v.cuisines
          .split(",")
          .map((x: string) => x.trim().toLowerCase())
          .filter(Boolean),
        ...(cover ? { image_url: cover } : {}),
        /*
         * Null rather than "". Both columns are read as "is there one", and
         * an empty string is a value: it would make Reserve believe there is
         * a booking page and open about:blank.
         */
        whatsapp_phone: v.whatsapp_phone.trim() || null,
        booking_url: v.booking_url.trim() || null,
        /*
         * Empty means this venue owns its menu. Null rather than "" because
         * the column is a uuid reference and an empty string is not one.
         */
        menu_shared_from: v.menu_shared_from || null,
        /*
         * The only dietary claim in this catalogue with a person behind it, so
         * it is only ever written from this form and never from a menu. Blank
         * stays null: nobody has asked, which a blank cell must not be allowed
         * to read as "no".
         */
        has_vegetarian_options:
          v.has_vegetarian_options === "yes"
            ? true
            : v.has_vegetarian_options === "no"
              ? false
              : null,
        dietary_source: v.dietary_source.trim() || null,
        dietary_checked_at:
          v.has_vegetarian_options === "" ? null : new Date().toISOString(),
        price_source: v.price_source,
        price_spread: Number(v.price_spread) || 0.3,
        min_party_size: Number(v.min_party_size) || 1,
        // Blank means no practical limit, which is different from zero.
        max_party_size: v.max_party_size === "" ? null : Number(v.max_party_size),
        dress_code: v.dress_code || null,
        instagram_handle: v.instagram_handle || null,
        google_maps_url: v.google_maps_url || null,
        lat: v.lat === "" ? null : Number(v.lat),
        lng: v.lng === "" ? null : Number(v.lng),
        // Null, not zero: "no floor" and "the floor is nothing" differ.
        minimum_spend_ghs:
          v.minimum_spend_ghs === "" ? null : Number(v.minimum_spend_ghs),
        /*
         * Always written, and always converted. These once went only when
         * the venue already had them, to survive a database without 0068,
         * but `...fields` above had already copied the raw boxes in, so a new
         * venue with them blank sent "" to a numeric column and could not be
         * saved at all. Blank is "not recorded", never zero.
         */
        service_charge_pct: v.service_charge_pct === "" ? null : Number(v.service_charge_pct),
        tax_added_pct: v.tax_added_pct === "" ? null : Number(v.tax_added_pct),
        charges_note: v.charges_note.trim() || null,
        entry_fee_ghs: v.entry_fee_ghs === "" ? null : Number(v.entry_fee_ghs),
        cuisine: v.cuisine === "" ? null : v.cuisine,
        opening_periods: hours.periods ?? null,
        opening_hours_text: hours.text ?? null,
        hours_synced_at: hours.periods ? new Date().toISOString() : null,
      };

      // Only an actual change to the number is a proposal. Everything else
      // leaves all four phone columns exactly as review left them.
      if (proposesNewNumber) {
        payload.phone_pending = typed;
        payload.phone_status = "pending";
        payload.phone_source = "admin edit, unreviewed";
      }

      /*
       * A new area gets created here rather than silently dropped. Google put
       * Game It Up at Atomic Junction, which is nowhere near anything already
       * in the catalogue, and the alternative to creating it is filing an
       * arcade in the wrong part of town.
       */
      if (newAreaName && !payload.area_id) {
        // In the venue's own city: a new Kumasi neighbourhood must not be filed under Accra.
        const lat = Number(payload.lat);
        const lng = Number(payload.lng);
        const city = Number.isFinite(lat) && Number.isFinite(lng) && payload.lat != null && payload.lng != null ? cityOf({ lat, lng }) : null;
        const created = await ensureAreaId(supabase, newAreaName, city ?? "Accra");
        if (created) payload.area_id = created.id;
      }

      let venueId = venue?.id;
      if (venueId) {
        const { error } = await supabase.from("venues").update(payload).eq("id", venueId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("venues")
          .insert(payload)
          .select("id")
          .single();
        if (error) throw error;
        venueId = data.id;
      }

      /*
       * Fixtures, in three statements: the rows removed, the new ones, and
       * the changed ones. After the venue itself, which a new one hangs off.
       */
      if (venueId) {
        const liveF = fixtures.filter((f) => !f._deleted && f.title.trim());
        const newF = (f: EditableSchedule) => f._tmpId.startsWith("new-");

        const rowForF = (f: EditableSchedule) => ({
          venue_id: venueId,
          weekday: f.weekday,
          starts_minute: minutesOf(f.starts),
          ends_minute: minutesOf(f.ends),
          title: f.title.trim(),
          // Blank is not zero: no cover recorded and free at the door are
          // different claims, and only one of them is ours to make.
          cover_ghs: f.cover_ghs === "" ? null : Number(f.cover_ghs),
          notes: f.notes.trim() || null,
          is_active: true,
          // Only once migration 0067 is in, or when it matters.
          ...(f.audience !== "everyone" || schedules.some((x) => "audience" in x) ? { audience: f.audience } : {}),
        });

        const dropF = fixtures.filter((f) => f._deleted && !newF(f) && f.id).map((f) => f.id!);
        if (dropF.length) {
          const { error } = await supabase.from("venue_schedules").delete().in("id", dropF);
          if (error) throw error;
        }

        const addF = liveF.filter(newF).map(rowForF);
        if (addF.length) {
          const { error } = await supabase.from("venue_schedules").insert(addF);
          if (error) throw error;
        }

        const editF = liveF.filter((f) => !newF(f) && f.id).map((f) => ({ id: f.id!, ...rowForF(f) }));
        if (editF.length) {
          const { error } = await supabase
            .from("venue_schedules")
            .upsert(editF, { onConflict: "id" });
          if (error) throw error;
        }
      }

      // The button says "Done" (AdminActivity), once; a second "Saved" here made it three.
      saved();
      // A new place goes on to its menu, which is what puts it in plans. Any
      // other goes back to the list, as it was left: same filter, same page.
      const next = !venue && venueId && !v.menu_shared_from ? `/admin/menu/${venueId}` : cameFrom("/admin/venues");
      setTimeout(() => router.push(next), 700);
      router.refresh();
    } catch (e: any) {
      setError(await explainSaveError(e));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Postgres names the constraint; a person needs the venue.
   *
   * "duplicate key value violates unique constraint
   * venues_google_place_id_idx" is true and useless: the one thing you want
   * to know is which venue already claims that Google listing, and that takes
   * one more query. Usually the answer is that the same place was added twice
   * under two spellings, and knowing the other name is the whole fix.
   */
  async function explainSaveError(e: any): Promise<string> {
    const message: string = e?.message ?? "Save failed, are you an admin?";
    if (e?.code !== "23505") return message;

    if (/google_place_id/.test(message)) {
      const { data } = await supabase
        .from("venues")
        .select("id, name")
        .eq("google_place_id", v.google_place_id)
        .maybeSingle();
      return data
        ? `${data.name} is already linked to this Google listing. ` +
            `Edit that one instead, or unlink it there first.`
        : "Another venue is already linked to this Google listing.";
    }

    if (/venues_name/.test(message)) return `There is already a venue called ${v.name}.`;
    return message;
  }

  async function remove() {
    if (!venue) return;
    if (!confirm(`Delete ${venue.name} and its menu?`)) return;
    setBusy(true);
    const { error } = await supabase.from("venues").delete().eq("id", venue.id);
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    saved();
    router.push(cameFrom("/admin/venues"));
    router.refresh();
  }

  /**
   * Fill the form from a Google Places result.
   *
   * Only the factual fields, and only ones Google actually returned. The price
   * bucket becomes our price band and stops there: it can say a place is
   * expensive, it cannot say a main course costs GHS 180, and plans are built
   * on the second kind of number.
   */
  function applyPlace(d: PlaceDetails) {
    const mappedType = venueTypeFromPlace(d.primaryType, d.types);
    const band = bandFromPriceLevel(d.priceLevel);

    /*
     * Where in town, which linking to Google used to leave blank.
     *
     * Filling everything else and silently leaving the area on whatever the
     * dropdown happened to show is worse than leaving it all blank: the form
     * looks complete, so nobody checks it, and the venue is filed in the first
     * area alphabetically. The area is what the planner groups stops by and
     * routes taxis between, so a wrong one quietly ruins the itinerary.
     */
    /*
     * Outside Accra the catalogue has few areas yet, so reading the address
     * against them only ever found the town: Olives on Ofori Kuragu Avenue
     * came out as "Kumasi". There the finer name Google gives decides, as in
     * Discover (neighbourhoodOf): a neighbourhood, else the municipal district
     * without the word "Municipal", else the town.
     */
    const city = d.lat != null && d.lng != null ? cityOf({ lat: d.lat, lng: d.lng }) : null;
    const finer =
      city && city !== "Accra"
        ? neighbourhoodOf({ addressParts: d.addressParts, localities: d.localities ?? [] }, city, areaCentres, { lat: d.lat, lng: d.lng })
        : null;
    const finerId = finer?.existing ? areaCentres.find((a) => a.name.toLowerCase() === finer.name.toLowerCase())?.id ?? null : null;
    const area: AreaMatch = finer
      ? finerId
        ? { existingId: finerId, name: finer.name, isNew: false, reason: "address" }
        : { existingId: null, name: finer.name, isNew: true, reason: "proposed" }
      : matchArea(d.addressParts, areaCentres, { lat: d.lat, lng: d.lng });
    setAreaOptions(area.alternatives ?? []);
    setNewAreaName(area.isNew ? area.name : null);
    setAreaNote(
      area.reason === "address"
        ? `Area read from the address: ${area.name}.`
        : area.reason === "nearby"
          ? area.alternatives && area.alternatives.length > 1
            ? `Closest to ${area.name}, but ${area.alternatives
                .slice(1)
                .map((a) => a.name)
                .join(" and ")} is about as near. Pick the right one.`
            : `Nearest area is ${area.name}, ${area.metres}m from its other venues.`
          : area.isNew
            ? `No area of ours is close. Google calls this "${area.name}", which will be created when you save.`
            : "Could not work out the area from Google. Pick one."
    );

    setHours({ periods: d.openingPeriods, text: d.openingHours });

    setV((cur) => ({
      ...cur,
      name: d.name || cur.name,
      type: mappedType ?? cur.type,
      price_band: band ?? cur.price_band,
      area_id: area.existingId ?? (area.isNew ? "" : cur.area_id),
      phone: d.phone ?? cur.phone,
      google_maps_url: d.googleMapsUri ?? cur.google_maps_url,
      lat: d.lat != null ? String(d.lat) : cur.lat,
      lng: d.lng != null ? String(d.lng) : cur.lng,
      google_place_id: d.id,
      business_status: d.businessStatus ?? "",
      price_level: d.priceLevel ?? "",
    }));

    const notes: string[] = [];
    if (!d.openingPeriods) {
      notes.push("Google has no opening hours for it, so nothing will stop a plan sending someone when it is shut");
    }
    if (d.businessStatus && d.businessStatus !== "OPERATIONAL") {
      notes.push(`Google says this place is ${d.businessStatus.replace(/_/g, " ").toLowerCase()}`);
    }
    if (!mappedType) notes.push("pick the type yourself, no confident mapping");
    if (d.priceRange) {
      notes.push(
        `Google lists ${d.priceRange.currency} ${d.priceRange.min ?? "?"}-${d.priceRange.max ?? "?"}`
      );
    }
    setToast(
      notes.length ? `Linked, ${notes.join("; ")}.` : "Linked to Google. Check it before saving."
    );
  }

  /**
   * Fill the form from a research draft.
   *
   * Only fields the research actually found are overwritten, a null comes
   * back as "not found", not as "clear what you already typed". The area is
   * resolved to an id and created when it is new, so adding a venue in a
   * neighbourhood we have never listed is not a separate errand.
   */
  async function applyDraft(d: VenueDraft) {
    let areaId = v.area_id;
    let createdArea = false;

    if (d.area_name) {
      const area = await ensureAreaId(supabase, d.area_name);
      if (area) {
        areaId = area.id;
        createdArea = area.created;
      }
    }

    setV((cur) => ({
      ...cur,
      name: d.canonical_name || cur.name,
      type: d.type ?? cur.type,
      area_id: areaId,
      description: d.description || cur.description,
      price_band: d.price_band ?? cur.price_band,
      avg_cost_per_person_ghs: d.avg_cost_per_person_ghs || cur.avg_cost_per_person_ghs,
      is_free: d.is_free || cur.is_free,
      vibe_tags: d.vibe_tags.length ? d.vibe_tags : cur.vibe_tags,
      best_for: d.best_for.length ? d.best_for : cur.best_for,
      reservation_required: d.reservation_required || cur.reservation_required,
      dress_code: d.dress_code ?? cur.dress_code,
      phone: d.phone ?? cur.phone,
      instagram_handle: d.instagram_handle ?? cur.instagram_handle,
      google_maps_url: d.google_maps_url ?? cur.google_maps_url,
      lat: d.lat != null ? String(d.lat) : cur.lat,
      lng: d.lng != null ? String(d.lng) : cur.lng,
    }));

    setToast(
      createdArea
        ? `Filled in, and added ${d.area_name} to your areas. Check it before saving.`
        : "Filled in, check it before saving."
    );
  }

  const setFixture = (id: string, fields: Partial<EditableSchedule>) => setFixtures((cur) => cur.map((x) => (x._tmpId === id ? { ...x, ...fields } : x)));
  const weekly = fixtures.filter((f) => !f._deleted);

  /** By town: with every town's neighbourhoods on file, one alphabetical list ran to hundreds. */
  const towns = useMemo(() => {
    const first = ["Accra", "Kumasi"];
    const rank = (t: string) => (first.includes(t) ? first.indexOf(t) : first.length);
    return [...new Set(areas.map((a) => a.city || "Accra"))]
      .sort((x, y) => rank(x) - rank(y) || x.localeCompare(y))
      .map((town) => ({ town, areas: areas.filter((a) => (a.city || "Accra") === town) }));
  }, [areas]);

  return (
    <div className="max-w-[820px]">
      <PlacesLookup initialName={v.name} linkedPlaceId={v.google_place_id || null} onApply={applyPlace} />

      <FieldGroup
        title="The place"
        end={
          venue?.id ? (
            <button type="button" className="btn2 btnsm" disabled={suggesting} onClick={() => void suggestWithGemini()}>
              <AdminIcon name="sparkles" size={15} /> {suggesting ? "Looking at its photos and menu…" : "Fill in with Gemini"}
            </button>
          ) : null
        }
      >
        {suggestion ? <GeminiNote suggestion={suggestion} cover={cover ?? venue?.image_url ?? null} onCover={setCover} /> : null}
        <Field label="Name">
          <input className="inp" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Type">
          <select className="capitalize" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as (typeof TYPES)[number] })}>
            {/* A type kept here though the list has moved on is still shown, not quietly changed. */}
            {[...new Set([...TYPES, v.type])].map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex min-w-0 flex-col">
          <label className="flbl" htmlFor="venue-area">
            Area
          </label>
          <select
            id="venue-area"
            value={v.area_id}
            onChange={(e) => {
              setV({ ...v, area_id: e.target.value });
              // Choosing an existing area cancels the pending new one.
              if (e.target.value) setNewAreaName(null);
            }}
          >
            {/* Only there while an area is about to be made. */}
            {newAreaName && !v.area_id ? <option value="">New area: {newAreaName}</option> : null}
            {towns.map((t) => (
              <optgroup key={t.town} label={t.town}>
                {t.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {newAreaName && !v.area_id ? (
            <input className="inp mt-2" value={newAreaName} onChange={(e) => setNewAreaName(e.target.value)} placeholder="Name for the new area" aria-label="Name for the new area" />
          ) : null}
          {/* Two areas can be as near as each other, and saying so beats picking one and looking certain. */}
          {areaOptions.length > 1 ? (
            <div className="adm-pills mt-2">
              {areaOptions.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="adm-pill"
                  aria-pressed={v.area_id === o.id}
                  onClick={() => {
                    setV({ ...v, area_id: o.id });
                    setNewAreaName(null);
                  }}
                >
                  {o.name} <b>{o.metres} m</b>
                </button>
              ))}
            </div>
          ) : null}
          {areaNote ? <span className="mt-1.5 text-[12.5px] text-mutedbrown">{areaNote}</span> : null}
        </div>
        <Field label="In the app" help="Off hides it from the app and from plans. Switch a place off when it has closed.">
          <Tick checked={v.is_active} onChange={(is_active) => setV({ ...v, is_active })}>
            Switched on
          </Tick>
        </Field>
        <Field label="Description" wide>
          <textarea className="ta min-h-[88px]" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </Field>
      </FieldGroup>

      <FieldGroup title="Price">
        <Field
          label="One person pays, GHS"
          help="What one person spends on a normal visit. 0 means nobody knows, and the place stays out of plans until it has a price or a menu. Free is for a beach, a park or a free museum: for a club that is free to get into, use Entry."
        >
          <>
            <input
              className="inp tabular-nums"
              type="number"
              aria-label="One person pays, GHS"
              disabled={v.is_free}
              value={v.is_free ? 0 : v.avg_cost_per_person_ghs}
              onChange={(e) => setV({ ...v, avg_cost_per_person_ghs: Number(e.target.value) })}
            />
            <Tick checked={v.is_free} onChange={(is_free) => setV({ ...v, is_free })}>
              The whole visit is free
            </Tick>
          </>
        </Field>
        <Field
          label="Entry, GHS"
          help="What the door usually charges. 0 is free entry; empty means nobody knows. A weekly night with its own cover uses that instead. On a night of several bars, each one after the first is priced by this alone."
        >
          <input className="inp tabular-nums" type="number" min={0} value={v.entry_fee_ghs} onChange={(e) => setV({ ...v, entry_fee_ghs: e.target.value })} placeholder="Not known" />
        </Field>
        <Field label="How sure are we?" help="An estimate is shown to people as a range, never as an exact price. “We don't know” leaves the place out of plans.">
          <div className="flex gap-2">
            <select className="min-w-0 flex-1" aria-label="How sure are we?" value={v.price_source} onChange={(e) => setV({ ...v, price_source: e.target.value as typeof v.price_source })}>
              <option value="menu">From a menu or a stated price</option>
              <option value="estimated">An estimate</option>
              <option value="unknown">We don&apos;t know</option>
            </select>
            {v.price_source === "estimated" ? (
              <select className="w-[104px]" aria-label="Give or take" value={v.price_spread} onChange={(e) => setV({ ...v, price_spread: e.target.value })}>
                {[...new Set(["0.15", "0.3", "0.5", v.price_spread])].map((x) => (
                  <option key={x} value={x}>
                    ± {Math.round(Number(x) * 100)}%
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </Field>
        <Field label="Price band">
          <select value={v.price_band} onChange={(e) => setV({ ...v, price_band: e.target.value as (typeof BANDS)[number] })}>
            {BANDS.map((b) => (
              <option key={b} value={b}>
                {b[0].toUpperCase() + b.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="How it charges" help="Per person is a menu or a cover charge. The rest are one price for the hour or for the whole group, split by however many go.">
          <div className="flex gap-2">
            <select className="min-w-0 flex-1" aria-label="How it charges" value={v.pricing_mode} onChange={(e) => setV({ ...v, pricing_mode: e.target.value as typeof v.pricing_mode })}>
              <option value="per_person">Per person</option>
              <option value="per_hour">Per hour, for the group</option>
              <option value="per_group">One price for the group</option>
              <option value="per_hour_per_person">Per hour, each person</option>
            </select>
            {v.pricing_mode !== "per_person" ? (
              <input
                className="inp w-[104px] tabular-nums"
                type="number"
                min={0}
                placeholder="GHS"
                aria-label={v.pricing_mode === "per_group" ? "Price for the group, GHS" : "Price for an hour, GHS"}
                value={v.unit_price_ghs}
                onChange={(e) => setV({ ...v, unit_price_ghs: e.target.value })}
              />
            ) : null}
          </div>
        </Field>
        <Field label="Minimum spend, GHS" help="Only if the place really has one. An arcade that sells play as a GHS 100 bag of tokens has a minimum of 100.">
          <input className="inp tabular-nums" type="number" min={0} value={v.minimum_spend_ghs} onChange={(e) => setV({ ...v, minimum_spend_ghs: e.target.value })} placeholder="None" />
        </Field>
        <Field label="Service charge, %" help="As the menu prints it, never a guess: it is added to plans. Empty means nobody has checked; 0 means there is none.">
          <input className="inp tabular-nums" type="number" min={0} max={30} step="0.5" value={v.service_charge_pct} onChange={(e) => setV({ ...v, service_charge_pct: e.target.value })} placeholder="Not checked" />
        </Field>
        <Field label="Tax added, %" help="Only when the menu says its prices leave out VAT and levies. It is added to plans.">
          <input className="inp tabular-nums" type="number" min={0} max={40} step="0.1" value={v.tax_added_pct} onChange={(e) => setV({ ...v, tax_added_pct: e.target.value })} placeholder="Not checked" />
        </Field>
        <Field label="What the menu says about charges" wide>
          <input className="inp" maxLength={200} value={v.charges_note} onChange={(e) => setV({ ...v, charges_note: e.target.value })} placeholder="Prices subject to 10% service charge and applicable taxes" />
        </Field>
      </FieldGroup>

      <FieldGroup title="Who it suits">
        <Field label="Vibe" wide>
          <Choices options={VIBES.map((t) => ({ id: t, label: t }))} on={v.vibe_tags} onToggle={(t) => setV({ ...v, vibe_tags: toggle(v.vibe_tags, t) })} />
        </Field>
        <Field label="Best for" wide>
          <Choices options={BEST_FOR} on={v.best_for} onToggle={(t) => setV({ ...v, best_for: toggle(v.best_for, t) })} />
        </Field>
        <Field label="Group size" help="Leave the second box empty for no limit. A padel court is 2 to 4.">
          <div className="flex items-center gap-2">
            <input className="inp min-w-0 flex-1 tabular-nums" type="number" min={1} aria-label="Fewest people" value={v.min_party_size} onChange={(e) => setV({ ...v, min_party_size: Number(e.target.value) })} />
            <span className="text-[13px] text-mutedbrown">to</span>
            <input className="inp min-w-0 flex-1 tabular-nums" type="number" min={1} aria-label="Most people" placeholder="Any" value={v.max_party_size} onChange={(e) => setV({ ...v, max_party_size: e.target.value })} />
          </div>
        </Field>
        <Field label="Dress code">
          <input className="inp" value={v.dress_code} onChange={(e) => setV({ ...v, dress_code: e.target.value })} placeholder="None" />
        </Field>
      </FieldGroup>

      <FieldGroup title="Food">
        <Field label="Local or continental" help="Somebody who asks for local food should not be sent for pasta. Leave it empty rather than guess: the place is still offered.">
          <select value={v.cuisine} onChange={(e) => setV({ ...v, cuisine: e.target.value })}>
            <option value="">Not known</option>
            <option value="local">Local: Ghanaian and West African</option>
            <option value="continental">Continental: everything else</option>
            <option value="both">Both</option>
          </select>
        </Field>
        <Field label="Kitchens" help="What it really cooks, with commas between. This is how somebody asking for Korean food finds it. Leave it empty if you don't know.">
          <input className="inp" placeholder="italian, seafood" value={v.cuisines} onChange={(e) => setV({ ...v, cuisines: e.target.value })} />
        </Field>
        <Field label="Vegetarian food" help="Ask the place: a menu can't tell you for sure.">
          <select value={v.has_vegetarian_options} onChange={(e) => setV({ ...v, has_vegetarian_options: e.target.value })}>
            <option value="">Nobody has asked</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Field>
        <Field label="Who said so, and when">
          <input className="inp" placeholder="The manager, by phone, 12 Sep" value={v.dietary_source} onChange={(e) => setV({ ...v, dietary_source: e.target.value })} />
        </Field>
        <Field label="Its menu" wide help="Branches can share one menu. Pick the branch that holds it, and a change there shows at every branch.">
          <select value={v.menu_shared_from} onChange={(e) => setV({ ...v, menu_shared_from: e.target.value })}>
            <option value="">Its own</option>
            {menuOwners.map((o) => (
              <option key={o.id} value={o.id}>
                Same as {o.name}
                {o.area ? `, ${o.area}` : ""}
              </option>
            ))}
          </select>
        </Field>
      </FieldGroup>

      <FieldGroup title="Contact and booking">
        <Field label="Instagram">
          <input className="inp" placeholder="@handle" value={v.instagram_handle} onChange={(e) => setV({ ...v, instagram_handle: e.target.value })} />
        </Field>
        <Field label="Phone" help="The number people can call. A new one waits under Phone numbers until you approve it. Emptying this box does not take a live number away: that is Withdraw, on the same page.">
          <input className="inp" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
        </Field>
        <Field label="WhatsApp for bookings" help="Used straight away, with no approval. Add it only if you know they answer there: a booking sent to a dead number fails without a word.">
          <input className="inp" placeholder="None" value={v.whatsapp_phone} onChange={(e) => setV({ ...v, whatsapp_phone: e.target.value })} />
        </Field>
        <Field label="Booking page" help="If there is one, the Reserve button opens it instead of calling or WhatsApp.">
          <input className="inp" placeholder="https://" value={v.booking_url} onChange={(e) => setV({ ...v, booking_url: e.target.value })} />
        </Field>
        <Field label="Google Maps link">
          <input className="inp" value={v.google_maps_url} onChange={(e) => setV({ ...v, google_maps_url: e.target.value })} />
        </Field>
        <Field label="Map pin">
          <div className="flex gap-2">
            <input className="inp min-w-0 flex-1 tabular-nums" aria-label="Latitude" placeholder="Latitude" value={v.lat} onChange={(e) => setV({ ...v, lat: e.target.value })} />
            <input className="inp min-w-0 flex-1 tabular-nums" aria-label="Longitude" placeholder="Longitude" value={v.lng} onChange={(e) => setV({ ...v, lng: e.target.value })} />
          </div>
        </Field>
        <Tick checked={v.reservation_required} onChange={(reservation_required) => setV({ ...v, reservation_required })}>
          Has to be booked ahead
        </Tick>
      </FieldGroup>

      <FieldGroup title="Opening hours" help="A closing time earlier than the opening one runs into the next day: a bar open until 2am is 21:00 to 02:00.">
        <HoursEditor
          raw={hours.periods}
          onChange={(periods) =>
            /*
             * Hand-edited hours drop the weekday text that came from Google
             * alongside them. That text is Google's rendering of Google's
             * periods; keeping it next to hours somebody has since changed
             * would leave two answers on the row, one of them quietly wrong.
             */
            setHours({ periods, text: null })
          }
        />
      </FieldGroup>

      <FieldGroup
        title="On every week"
        help="Karaoke on Thursdays, a band on Fridays. Something on one date only is an event. An end time earlier than the start runs past midnight."
        end={
          <button
            type="button"
            className="btn2 btnsm"
            onClick={() =>
              setFixtures((cur) => [
                ...cur,
                // Thursday evening, because that is when this sort of thing usually is.
                { _tmpId: `new-${Date.now()}-${cur.length}`, weekday: 4, starts: "19:00", ends: "22:00", title: "", cover_ghs: "", notes: "", audience: "everyone" },
              ])
            }
          >
            <AdminIcon name="plus" size={15} /> Add one
          </button>
        }
      >
        {weekly.length ? (
          weekly.map((f) => (
            <div key={f._tmpId} className="adm-card grid gap-x-4 gap-y-3 sm:grid-cols-2 md:col-span-2 lg:grid-cols-4">
              <Field label="What">
                <input className="inp" placeholder="Karaoke" value={f.title} onChange={(e) => setFixture(f._tmpId, { title: e.target.value })} />
              </Field>
              <Field label="Day">
                <select value={f.weekday} onChange={(e) => setFixture(f._tmpId, { weekday: Number(e.target.value) })}>
                  {SCHEDULE_DAYS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="From">
                <input type="time" className="inp" value={f.starts} onChange={(e) => setFixture(f._tmpId, { starts: e.target.value })} />
              </Field>
              <Field label="To">
                <input type="time" className="inp" value={f.ends} onChange={(e) => setFixture(f._tmpId, { ends: e.target.value })} />
              </Field>
              <Field label="Cover, GHS">
                <input type="number" min={0} className="inp" placeholder="Not known" value={f.cover_ghs} onChange={(e) => setFixture(f._tmpId, { cover_ghs: e.target.value === "" ? "" : Number(e.target.value) })} />
              </Field>
              <Field label="Who can come">
                <select value={f.audience} onChange={(e) => setFixture(f._tmpId, { audience: e.target.value as Audience })}>
                  <option value="everyone">Everyone</option>
                  <option value="women">Ladies only</option>
                  <option value="men">Men only</option>
                </select>
              </Field>
              <Field label="Note">
                <input className="inp" value={f.notes} onChange={(e) => setFixture(f._tmpId, { notes: e.target.value })} />
              </Field>
              <div className="flex items-end">
                <button type="button" className="btn2 btnsm !text-staletext" onClick={() => setFixture(f._tmpId, { _deleted: true })}>
                  Remove
                </button>
              </div>
            </div>
          ))
        ) : (
          <p className="text-[14px] text-mutedbrown md:col-span-2">Nothing every week.</p>
        )}
      </FieldGroup>

      <SaveBar error={error}>
        {venue ? (
          <button type="button" className="btn2 btnsm !text-staletext" onClick={remove} disabled={busy}>
            Delete
          </button>
        ) : null}
        <button type="button" className="btn btnsm px-7" onClick={save} disabled={busy || !v.name.trim()}>
          {busy ? "Saving…" : venue ? "Save" : "Add this venue"}
        </button>
      </SaveBar>

      {toast && <Toast message={toast} />}
    </div>
  );
}

/** A box to tick, the height of the fields beside it. */
function Tick({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-[38px] w-fit cursor-pointer items-center gap-2.5 text-[14px]">
      <input type="checkbox" className="h-[17px] w-[17px]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/** Any of a few, pressed on and off. */
function Choices({ options, on, onToggle }: { options: { id: string; label: string }[]; on: string[]; onToggle: (id: string) => void }) {
  return (
    <div className="adm-pills">
      {options.map((o) => (
        <button key={o.id} type="button" className="adm-pill" aria-pressed={on.includes(o.id)} onClick={() => onToggle(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

type Suggestion = { reasons: string; photos: { url: string; verdict: string; note: string }[]; bestPhoto: string | null; model: string };

/** What Gemini went by, and what it thought of the photos. */
function GeminiNote({ suggestion, cover, onCover }: { suggestion: Suggestion; cover: string | null; onCover: (url: string) => void }) {
  const told = suggestion.photos.filter((p) => p.verdict !== "good" || p.url === suggestion.bestPhoto);
  return (
    <div className="adm-card text-[13.5px] md:col-span-2">
      <p className="text-mutedbrown">{suggestion.reasons}</p>
      {told.length ? (
        <div className="mt-3 flex flex-wrap gap-3">
          {told.map((p) => (
            <div key={p.url} className="w-[150px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="h-[96px] w-full rounded-lg object-cover" />
              <div className={`mt-1 text-[12.5px] font-semibold ${p.verdict === "good" ? "text-[#15803D]" : "text-flame"}`}>{p.url === suggestion.bestPhoto ? "The best one" : p.verdict.replace(/_/g, " ")}</div>
              {p.note ? <div className="text-[12px] text-mutedbrown">{p.note}</div> : null}
              {p.url === suggestion.bestPhoto && cover !== p.url ? (
                <button type="button" className="text-[12.5px] font-semibold text-flame" onClick={() => onCover(p.url)}>
                  Make it the cover
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : suggestion.photos.length ? (
        <p className="mt-1 text-[#15803D]">The photos look right.</p>
      ) : null}
    </div>
  );
}
