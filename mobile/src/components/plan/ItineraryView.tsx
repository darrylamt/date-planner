import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, InteractionManager, Keyboard, Linking, Platform, Share, View, useWindowDimensions } from "react-native";
import Animated, { runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue } from "react-native-reanimated";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
/*
 * The legacy entry point, deliberately.
 *
 * expo-calendar 57 deprecated the functional API and made the deprecation
 * throw rather than warn: requestCalendarPermissionsAsync imported from
 * "expo-calendar" raises "Method ... is deprecated" and the permission
 * dialog never appears. Three builds were spent looking for the cause in the
 * Info.plist and in iOS 17's permission split, because the message the user
 * saw was our own "could not add to your calendar" and it fitted that story
 * perfectly.
 *
 * "expo-calendar/legacy" is the same functions, supported, and keeps this
 * file unchanged. Migrating to the object-oriented API in ./next is the
 * eventual move, but not on the build before an App Store submission.
 */
import * as Calendar from "expo-calendar/legacy";
import * as Haptics from "expo-haptics";
import { closeOrHome } from "../HomeBack";
import { Toast } from "../Toast";
import { BAR } from "../venue/VenueBar";
import { BUTTON, EDGE, FIELD } from "../venue/VenueTop";
import { Confetti } from "../redesign/Confetti";
import { forParty } from "../redesign/Questions";
import { PlanBar, useIsSolid, useSolid } from "./PlanBar";
import { PlanNews } from "./PlanNews";
import { PlanFoot, PlanRoad, ROAD, type RoadStop } from "./PlanRoad";
import { StopPage, type StopActs } from "./StopPage";
import { WholePlan, type PlanMoney, type TodoLine } from "./WholePlan";
import { useSwipeHint } from "./useSwipeHint";
import { useAuth } from "../../lib/useAuth";
import { clockBare, clockSays, factsOf } from "../../lib/stopFacts";
import { useTheme } from "../../lib/useTheme";
import { ghs, instagramUrl, longDate } from "../../lib/format";
import { chargeableSubtotal, chargesOn, chargesTotal, isDriving, liveConfidence } from "../../lib/budget";
import { partyLabel } from "../../lib/planConstants";
import { createReservation, fetchPlanResponses, fetchSurprise, fetchVenueContact, setPlannerNote, setSurprise, type PlanResponse } from "../../lib/data";
import { fetchAllowance } from "../../lib/chat";
import { ProSheet } from "../profile/ProSheet";
import { planEmailHtml, planMailto } from "../../lib/planEmail";
import { nativeOptional } from "../../lib/nativeOptional";
import { notice } from "../../lib/pop";
import { canFollow, follow, followingSlug, refreshLiveActivity, unfollow } from "../../lib/liveActivity";
import { whenWord, whereTheNightIs } from "../../lib/nightClock";
import { shakeAvailable, useShake } from "../../lib/shake";
import { fetchNextSpots, type NextSpot } from "../../lib/api";
import { NextSpotSheet } from "./NextSpotSheet";
import { afterSharing } from "../../lib/review";
import { billFromPlan, setBillSource } from "../../lib/bill";
import { track, trackStops } from "../../lib/signals";
import { swapStopLocally } from "../../lib/swapStop";
import { NoteSheet } from "./NoteSheet";
import { TrialCard } from "./TrialCard";
import { useSendOrShare } from "../groups/SendToGroupSheet";
import { PickupSheet } from "./PickupSheet";
import { VibeCheck } from "./VibeCheck";
import { giftsForOccasion, pickupLine, pickupTotal } from "../../lib/pickups";
import type { PickupChoice } from "../../lib/pickups";
import type {
  Itinerary,
  ItineraryOrder,
  PlanInputs,
} from "../../lib/types";
import { useLook } from "../../lib/appearance";
import type { ReserveChannel } from "../redesign/FlipCard";
import { SITE_URL } from "../../lib/site";

// Links people see go to the site's own name (site.ts).
const WEB_URL = SITE_URL;

/*
 * The Mail composer arrived with the 1.1.0 build. Resolved defensively, so a
 * phone on an older binary that gets this bundle over the air sends the
 * plain email instead of losing the button.
 */
function mailComposer() {
  return nativeOptional(() => require("expo-mail-composer") as typeof import("expo-mail-composer"));
}

export function ItineraryView({
  inputs,
  itinerary,
  onItineraryChange,
  onEdit,
  hideEditButton,
  onSave,
  shareSlug,
  saving,
  initialNote = null,
  askVibe = false,
  top = null,
  autoShare = false,
  footer = null,
  onClose,
  startLast = false,
  news = null,
  covered = false,
  onSeen,
}: {
  /** Given for a plan just made: its way out is Home, and where "back" would be is the way to change it. */
  onClose?: () => void;
  /** What had to be done differently from what they asked, to be read before the rest of it. */
  news?: string | null;
  /** It is here but not on the screen yet: the loading screen is still over it (PlanLanding). */
  covered?: boolean;
  /** The stop it opens on can be seen, photo and all. */
  onSeen?: () => void;
  /** Open on the whole plan rather than the first stop: "Did you go?" is there, waiting. */
  startLast?: boolean;
  /** Shown on the whole plan, above its stops: a saved plan's "Did you go?" (WentCard). */
  top?: React.ReactNode;
  inputs: PlanInputs;
  itinerary: Itinerary;
  onItineraryChange: (it: Itinerary) => void;
  onEdit: () => void;
  /** The screen offers Edit in its header, so the plan does not end with "Edit my answers" too. */
  hideEditButton?: boolean;
  /** Persists the plan and resolves to its share slug (null if not signed in). */
  onSave: () => Promise<string | null>;
  shareSlug: string | null;
  saving: boolean;
  /** The note already on the saved plan, if this is one. */
  initialNote?: string | null;
  /** Ask whether the plan fits the vibe they chose. Fresh plans only. */
  askVibe?: boolean;
  /** Open the share sheet as soon as the plan is up: the Plans list's share button lands here. */
  autoShare?: boolean;
  /** Instead of the share bar: a plan opened from a group is answered and settled there, not sent on. */
  footer?: React.ReactNode;
}) {
  const c = useTheme();
  const look = useLook();
  const [reservingIndex, setReservingIndex] = useState<number | null>(null);
  // The card turned over for a reservation (FlipCard): which stop, and what its back says.
  const [flip, setFlip] = useState<{ index: number; when: string; who: string; channels: ReserveChannel[]; mapListing: (() => void) | null } | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);
  // Always the same one: the toast starts its time again with another.
  const doneWithToast = useCallback(() => setToast(null), []);
  const [noteOpen, setNoteOpen] = useState(false);
  // "share" is the note asked for on the way to the share sheet; "edit" is
  // changing it afterwards from the card, with no share at the end.
  const [noteMode, setNoteMode] = useState<"share" | "edit">("share");
  const [note, setNote] = useState<string | null>(initialNote?.trim() || null);
  useEffect(() => setNote(initialNote?.trim() || null), [initialNote]);
  /*
   * What the people it was sent to answered on its page (0107), read whenever
   * the plan comes back on screen: the push that says "Ama is in" opens here.
   */
  const [responses, setResponses] = useState<PlanResponse[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!shareSlug) return;
      let live = true;
      void fetchPlanResponses(shareSlug).then((r) => live && setResponses(r));
      return () => {
        live = false;
      };
    }, [shareSlug])
  );
  /*
   * Who the button sends it to (owner, 12 Nov 2026): "Send to Ama" is a thing
   * to do; "Save & share" was a thing the app could do. In thirty days about
   * five plans in 435 were shared.
   */
  const sendTitle = (() => {
    const first = inputs.partner?.name?.trim().split(/\s+/)[0];
    const date = inputs.occasion === "first_date" || inputs.occasion === "date_night" || inputs.occasion === "anniversary";
    if (date && first) return `Send to ${first.slice(0, 14)}`;
    if (date) return "Send to your date";
    if (inputs.occasion === "solo_day" || inputs.occasion === "business_meeting" || inputs.partySize < 2) return shareSlug ? "Share plan" : "Save & share";
    return inputs.partySize > 2 ? "Send to the group" : "Send it to them";
  })();
  const [pickupOpen, setPickupOpen] = useState(false);
  const [pickup, setPickup] = useState<PickupChoice | null>(null);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  /*
   * Surprise mode (0112, Pro): read when the share sheet opens, switched from
   * it. Free accounts see the row locked, and tapping it offers Pro.
   */
  const [surprise, setSurpriseState] = useState(false);
  const groups = useSendOrShare();
  const [tier, setTier] = useState<"free" | "pro" | null>(null);
  const [proOpen, setProOpen] = useState(false);
  async function readSurprise(slug: string) {
    const [on, allowance] = await Promise.all([fetchSurprise(slug), fetchAllowance().catch(() => null)]);
    setSurpriseState(on);
    setTier(allowance?.tier ?? null);
  }
  /*
   * Shown on the plan itself, beside Send, not only inside the share sheet:
   * tucked in there, people sharing never found it (owner, 16 Nov 2026).
   */
  useEffect(() => {
    let live = true;
    void fetchAllowance()
      .catch(() => null)
      .then((a) => live && setTier(a?.tier ?? null));
    if (shareSlug) void fetchSurprise(shareSlug).then((on) => live && setSurpriseState(on));
    return () => {
      live = false;
    };
  }, [shareSlug]);
  async function toggleSurprise(say = false) {
    // Asked again when it was not known, so Pro is never offered to somebody who has it.
    const has = tier ?? (await fetchAllowance().catch(() => null))?.tier ?? null;
    if (!has) return setToast("That didn't work. Check your connection and try again.");
    setTier(has);
    // A plan not saved yet is saved first: the switch lives on the saved plan.
    const slug = pendingSlug ?? shareSlug ?? (has === "pro" ? await keep() : "unsaved");
    if (!slug) return;
    if (has !== "pro") {
      setNoteOpen(false);
      setPendingSlug(null);
      await waitForModalToClose();
      setProOpen(true);
      return;
    }
    const next = !surprise;
    setSurpriseState(next);
    void Haptics.selectionAsync();
    if (!(await setSurprise(slug, next))) {
      setSurpriseState(!next);
      setToast("Surprise mode did not switch. Try again.");
    } else if (say) setToast(next ? "Surprise mode is on. They see the first stop, and the rest as you go." : "Surprise mode is off. They see the whole plan.");
  }
  /*
   * Tonight on the Lock Screen. Offered from six hours before the first stop
   * until the last one ends, on a saved plan (the activity opens it by its
   * link), and kept in step when a stop is swapped while it is followed.
   */
  const followable = canFollow(shareSlug, inputs, itinerary);
  const [following, setFollowing] = useState(false);
  useEffect(() => {
    let live = true;
    void followingSlug().then((s) => live && setFollowing(Boolean(shareSlug) && s === shareSlug));
    return () => {
      live = false;
    };
  }, [shareSlug]);
  useEffect(() => {
    if (following && shareSlug) void refreshLiveActivity({ slug: shareSlug, inputs, itinerary });
  }, [following, shareSlug, inputs, itinerary]);

  /*
   * Where next: on the night, from the stop it has reached. Shaking the phone
   * asks (from build 24, which can feel it), and so does the button, so it
   * is never only a hidden gesture. One request brings a short list; each
   * shake after moves along it, and the end of it asks again for more.
   */
  const nightOn = whereTheNightIs(inputs, itinerary) != null;
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  const [nextOpen, setNextOpen] = useState(false);
  const [nextLoading, setNextLoading] = useState(false);
  const [spots, setSpots] = useState<NextSpot[]>([]);
  const [spotIndex, setSpotIndex] = useState(0);
  const [rideFrom, setRideFrom] = useState<{ lat: number; lng: number } | null>(null);

  async function whereNext() {
    if (nextLoading) return;
    setNextOpen(true);
    if (spotIndex + 1 < spots.length && nextOpen) {
      void Haptics.selectionAsync();
      setSpotIndex((i) => i + 1);
      return;
    }
    const at = whereTheNightIs(inputs, itinerary);
    if (!at) return;
    setNextLoading(true);
    const res = await fetchNextSpots({
      anchorVenueId: itinerary.stops[at.anchor]?.venue_id ?? null,
      date: at.date,
      time: at.time,
      occasion: inputs.occasion,
      vibes: inputs.vibes ?? [],
      partySize: inputs.partySize,
      city: inputs.city,
      // Not anywhere already in the plan, nor anywhere already shown tonight.
      exclude: [
        ...itinerary.stops.map((s) => s.venue_id).filter((id): id is string => Boolean(id)),
        ...spots.map((s) => s.id),
      ].slice(0, 40),
    });
    setNextLoading(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (res && res.spots.length) {
      setSpots(res.spots);
      setSpotIndex(0);
      setRideFrom(res.from);
    } else {
      setSpots([]);
      setSpotIndex(0);
    }
  }

  useShake(() => void whereNext(), focused && nightOn);

  async function toggleFollow() {
    if (!shareSlug) return;
    if (following) {
      await unfollow();
      setFollowing(false);
      setToast("Off your Lock Screen.");
      return;
    }
    const said = await follow(shareSlug, inputs, itinerary);
    setFollowing((await followingSlug()) === shareSlug);
    setToast(said);
  }

  // Read from the inputs rather than inferred from a zero hop cost: an old
  // plan saved before this existed has real fares and must keep showing them.
  const driving = isDriving(inputs);

  /**
   * Swap a stop for its next alternate.
   *
   * Alternates are chosen by the planner at the same time as the stop itself,
   * so this is a local substitution: no request, no wait, and no chance of the
   * swap costing more than the budget allows. The old venue rotates to the
   * back of the list, so tapping repeatedly cycles the options rather than
   * running out after one.
   *
   * Transport is left alone. A different venue would shift the hop estimate,
   * but most of the catalogue has no coordinates and falls back to a flat
   * per-hop figure anyway, so recomputing here would imply a precision the
   * number does not have.
   */
  function handleSwap(index: number) {
    const result = swapStopLocally(itinerary, index, inputs.budget);
    if (!result) {
      // Usually the hour, not the catalogue: at 6 am on a Saturday one cafe in Accra is open.
      const at = itinerary.stops[index]?.arrival_time;
      setToast(at ? `Nothing else open nearby fits at ${at}.` : "Nothing else fits here.");
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // What was turned down and what took its place: a venue's pull, and their taste (signals.ts).
    track("swapped_away", itinerary.stops[index]?.venue_id, { planKey: itinerary.plan_key, occasion: inputs.occasion });
    track("swapped_in", result.itinerary.stops[index]?.venue_id, { planKey: itinerary.plan_key, occasion: inputs.occasion });
    onItineraryChange(result.itinerary);
    setToast(result.message);
  }

  /** Menu edits recompute food and overall totals locally, no round trip. */
  function handleOrdersChange(index: number, orders: ItineraryOrder[]) {
    const stop = itinerary.stops[index];
    /*
     * The venue's service charge and tax follow the order: add a dish and
     * they grow with it. A plan from before charges were recorded carries no
     * rates and keeps whatever charges it was given, which is none.
     */
    const charges = stop?.charge_rates ? chargesOn(chargeableSubtotal(orders), stop.charge_rates) : (stop?.charges ?? []);
    const stopCost = Math.round(orders.reduce((sum, o) => sum + Number(o.price_ghs), 0) + chargesTotal(charges));
    const stops = itinerary.stops.map((s, i) =>
      i === index ? { ...s, orders, charges, est_cost_ghs: stopCost } : s
    );
    const food = Math.round(stops.reduce((sum, s) => sum + Number(s.est_cost_ghs), 0));
    const est = Math.round(food + Number(itinerary.transport_total_ghs));

    onItineraryChange({ ...itinerary, stops, food_total_ghs: food, est_total_ghs: est });

    if (est > inputs.budget) {
      setToast(`Heads up, now ${ghs(est - inputs.budget)} over budget`);
    }
  }

  /**
   * Ask before booking anything, and offer every way they can be reached.
   *
   * Reserve is the one action on this screen that reaches outside the app and
   * cannot be taken back, so it still asks first, naming the venue, the day
   * and the time, because "are you sure" on its own asks somebody to remember
   * what they tapped.
   *
   * The venue's channels are fetched before the question rather than after,
   * so the question can be the choice: one dialog whose buttons are the ways
   * this place actually takes bookings. It used to pick one channel on their
   * behalf and, for a place with none on file, end at "we will follow up" --
   * which nobody did.
   *
   * WhatsApp is offered on the ordinary phone number too, labelled as a try.
   * Most of those numbers are lines somebody answers rather than WhatsApp
   * accounts, which is why this never opened WhatsApp silently; offered as a
   * choice beside Call, the person decides, and WhatsApp itself says so when a
   * number is not on it.
   */
  async function handleReserve(index: number) {
    if (reservingIndex !== null) return;
    const stop = itinerary.stops[index];
    setReservingIndex(index);

    let contact: Awaited<ReturnType<typeof fetchVenueContact>> = null;
    try {
      contact = await fetchVenueContact(stop.venue_id);
    } catch {
      contact = null;
    } finally {
      setReservingIndex(null);
    }

    const when = `${longDate(inputs.date)} at ${stop.arrival_time}`;
    const who = partyLabel(inputs.partySize);
    const message =
      `Hello ${stop.name}! I would like to reserve a table for ${who} on ${when}. ` +
      `Please confirm availability. (sent via Duro)`;

    /*
     * The event's own link first, then the venue's.
     *
     * A ticketed night at a restaurant is not booked through the restaurant,
     * and sending somebody to the venue's table-booking page for a festival
     * is sending them to the wrong place confidently.
     */
    const booking = stop.event?.booking_url?.trim() || contact?.booking_url?.trim() || null;
    const whatsapp = waNumber(contact?.whatsapp_phone) ?? waNumber(contact?.phone);
    const dial = contact?.phone?.replace(/[^\d+]/g, "") || null;
    const instagram = instagramUrl(contact?.instagram_handle ?? stop.instagram_handle);

    const channels: { text: string; open: () => Promise<void>; toast: string }[] = [];
    if (booking) {
      channels.push({
        text: "Booking page",
        open: () => Linking.openURL(booking),
        toast: "Opening their booking page.",
      });
    }
    if (whatsapp) {
      channels.push({
        text: contact?.whatsapp_phone ? "WhatsApp" : "Try WhatsApp",
        open: () => Linking.openURL(`https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`),
        toast: "Message written, send it and they will confirm.",
      });
    }
    if (dial) {
      channels.push({
        text: "Call",
        open: () => Linking.openURL(`tel:${dial}`),
        toast: "Calling them.",
      });
    }
    if (instagram) {
      channels.push({
        text: "Message on Instagram",
        open: () => Linking.openURL(instagram),
        toast: "Opening their Instagram, a DM usually gets an answer.",
      });
    }

    /*
     * On the back of the stop's own card, turned over (owner, 3 Nov 2026), in
     * place of the phone's action sheet. With no way to book, the back says
     * so and offers the map listing.
     */
    const maps = stop.google_maps_url;
    setFlip({
      index,
      when,
      who,
      mapListing: maps ? () => void Linking.openURL(maps) : null,
      channels: channels.map((ch) => ({
        text: ch.text,
        open: () => {
          setFlip(null);
          void reserveVia(index, ch);
        },
      })),
    });
  }

  async function reserveVia(index: number, channel: { open: () => Promise<void>; toast: string }) {
    if (reservingIndex !== null) return;
    const stop = itinerary.stops[index];
    setReservingIndex(index);
    try {
      /*
       * Logged but not waited on: a slow write must not sit between somebody
       * and the venue they are trying to reach, and a failed one loses our
       * note of it, not their table.
       */
      void createReservation({
        venueId: stop.venue_id,
        venueName: stop.name,
        planSlug: shareSlug,
        /*
         * The size they actually asked for. This was hardcoded to two, which
         * was true while every pathway was an evening for a couple.
         */
        partySize: inputs.partySize,
        date: inputs.date,
        arrivalTime: stop.arrival_time,
        guestName: inputs.partner.name,
      }).catch(() => undefined);

      await channel.open();
      const stops = itinerary.stops.map((s, i) =>
        i === index ? { ...s, reservation_requested: true } : s
      );
      onItineraryChange({ ...itinerary, stops });
      setToast(channel.toast);
    } catch {
      setToast("Could not open that. Try another way.");
    } finally {
      setReservingIndex(null);
    }
  }

  /**
   * Email the plan.
   *
   * Saving first so the mail carries a working link, but a failed save is not
   * fatal here: the body holds the whole itinerary, so an unsaved plan still
   * sends usefully, it just goes without the online version.
   */
  async function handleEmail() {
    let slug = shareSlug;
    if (!slug) {
      try {
        slug = await keep();
      } catch {
        slug = null;
      }
    }

    const url = slug ? `${WEB_URL}/p/${slug}` : null;
    /*
     * The designed email where the phone can compose one: Apple Mail with an
     * account set up. Anywhere else, Gmail or a phone with no Mail account or
     * a build from before the composer was added, a mailto link can only
     * carry plain text, so it gets the plain version, which says the same.
     */
    const composer = mailComposer();
    if (composer) {
      try {
        if (await composer.isAvailableAsync()) {
          const { subject, html } = planEmailHtml(itinerary, inputs, url, note);
          await composer.composeAsync({ subject, body: html, isHtml: true });
          return;
        }
      } catch {
        // Fall through to the plain one.
      }
    }
    try {
      await Linking.openURL(planMailto(itinerary, inputs.date, url, "", note));
    } catch {
      setToast("No mail app is set up on this device.");
    }
  }

  /**
   * Ask for a line to go on the card before sending it.
   *
   * Prompted at the moment of sharing rather than during planning, which is
   * when someone actually knows what they want to say, and skippable because
   * a card with no note is the normal case rather than an unfinished one.
   */
  const autoShared = useRef(false);
  useEffect(() => {
    if (!autoShare || !shareSlug || autoShared.current) return;
    autoShared.current = true;
    const t = setTimeout(() => void handleShare(), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoShare, shareSlug]);

  async function handleShare() {
    const slug = shareSlug ?? (await keep());
    if (!slug) return; // asked to sign in, or told that it did not save
    trackStops("shared", itinerary, inputs.occasion);

    const link = () => {
      // The sheet decides; sharing continues in shareWith once it closes.
      setPendingSlug(slug);
      setNoteMode("share");
      void readSurprise(slug);
      setNoteOpen(true);
    };
    // A surprise stays out of groups: whoever it is for may be in one, and all of it would show.
    if (surprise) link();
    else groups.offer({ kind: "plan", slug, name: itinerary.title }, link);
  }

  /** Change or clear the note later, from the card that shows it. */
  async function saveNoteOnly(text: string | null) {
    setNoteOpen(false);
    if (!shareSlug || text == null) return;
    const saved = await setPlannerNote(shareSlug, text);
    if (!saved) {
      setToast("The note did not save. Try again.");
      return;
    }
    setNote(text.trim() || null);
    setToast(text.trim() ? "Note saved. They will see it when they open the link." : "Note removed.");
  }

  /**
   * Save the note if one was written, then open the share sheet either way.
   *
   * The wait is not padding. iOS will not present the share sheet while
   * another modal is still on screen, and the note sheet is a modal that has
   * only just been told to close, so calling Share.share in the same tick puts
   * it behind a view that is mid-dismissal and nothing appears. "Add it and
   * share" happened to work by accident, because awaiting the note save gave
   * the dismissal time it needed; "Share without a note" has nothing to await
   * and so did nothing at all.
   */
  async function shareWith(picked: string | null) {
    const slug = pendingSlug;
    setNoteOpen(false);
    setPendingSlug(null);
    if (!slug) return;

    /*
     * "Share without a note" on a plan that already has one means without it,
     * so the old note comes off rather than riding along unseen by the sender.
     */
    const wanted = picked ?? (note ? "" : null);
    if (wanted != null) {
      const saved = await setPlannerNote(slug, wanted);
      if (saved) setNote(wanted.trim() || null);
      else setToast("The note did not save, sharing anyway.");
    }
    const sending = picked?.trim() || null;

    await waitForModalToClose();

    const url = `${WEB_URL}/p/${slug}`;
    /*
     * The note leads the message as well as the page, so it is read in the
     * chat even by somebody who never taps the link.
     */
    const said = sending
      ? `"${sending}"\n\nOur plan for ${longDate(inputs.date)}`
      : `Our plan for ${longDate(inputs.date)}`;
    try {
      /*
       * The link goes in exactly one of these, and which one depends on the
       * platform.
       *
       * iOS treats `message` and `url` as two separate items and hands both to
       * whatever you picked, so a message with the link already in it arrives
       * in WhatsApp as the sentence followed by the same link again. Android
       * ignores `url` entirely, so leaving it out there would send a sentence
       * with nothing to tap.
       */
      const result = await Share.share(
        Platform.OS === "ios" ? { message: said, url } : { message: `${said}, ${url}` }
      );
      // Sent, not just opened: the moment to perhaps ask for a rating (see review.ts).
      if (result.action === Share.sharedAction) void afterSharing();
    } catch {
      setToast("Could not open the share sheet.");
    }
  }

  /** Writes each stop to the phone's calendar as its own timed event. */
  /**
   * Put every stop in the phone's calendar.
   *
   * ── why finding the calendar is the hard part ───────────────────────────
   * iOS 17 split calendar permission in two. An app can be granted write-only
   * access, which is enough to add an event and not enough to list calendars,
   * and getDefaultCalendarAsync reads before it writes. On a phone that
   * granted write-only it throws, the old catch reported "could not add to
   * your calendar", and there was nothing anywhere saying which of a dozen
   * things had gone wrong.
   *
   * So: ask for full access, fall back to enumerating and picking something
   * modifiable, and if even that fails say what the phone actually said rather
   * than a sentence that fits every failure equally badly.
   */
  async function handleAddToCalendar() {
    /*
     * Every failure below says which one it was.
     *
     * This has been "fixed" twice from a guess -- first by hardening the
     * JavaScript, then by adding the Info.plist key iOS 17 needs -- and it
     * has failed twice more, because "could not add to your calendar" fits
     * eight different causes equally well and names none of them. A message
     * that cannot distinguish a denied permission from a phone with no
     * writable calendar is a message that costs a round trip every time.
     */
    let status: string;
    let canAskAgain: boolean;
    try {
      const perm = await Calendar.requestCalendarPermissionsAsync();
      status = perm.status;
      canAskAgain = perm.canAskAgain;
    } catch (e) {
      setToast(`Calendar permission failed: ${(e as Error)?.message ?? "unknown"}`);
      return;
    }

    if (status !== "granted") {
      notice(
        "Calendar access needed",
        (canAskAgain
          ? "Duro needs permission to add your plan to your calendar."
          : "Turn on Calendars for Duro in Settings, then try again.") + `\n\n(status: ${status})`,
        [
          { text: "Not now", style: "cancel" },
          ...(canAskAgain
            ? []
            : [{ text: "Open Settings", onPress: () => void Linking.openSettings() }]),
        ]
      );
      return;
    }

    try {
      /*
       * The default calendar where there is one, otherwise the first that will
       * actually accept an event. A phone with only subscribed calendars, and
       * one granted write-only access, both land here rather than failing.
       */
      let calendarId: string | null = null;
      let why = "";
      try {
        calendarId = (await Calendar.getDefaultCalendarAsync())?.id ?? null;
        if (!calendarId) why = "no default calendar";
      } catch (e) {
        why = `default lookup threw: ${(e as Error)?.message ?? "unknown"}`;
      }

      if (!calendarId) {
        try {
          const all = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
          const writable = all.filter((cal) => cal.allowsModifications);
          calendarId = writable[0]?.id ?? null;
          if (!calendarId) why = `${all.length} calendars, none writable`;
        } catch (e) {
          why = `${why}; listing threw: ${(e as Error)?.message ?? "unknown"}`;
        }
      }

      if (!calendarId) {
        setToast(`No calendar accepted the event (${why}).`);
        return;
      }

      /*
       * Counted rather than assumed. A stop whose time cannot be parsed is
       * skipped, and silently skipping all of them while reporting success is
       * how somebody turns up to an empty calendar on the night.
       */
      let added = 0;
      for (const stop of itinerary.stops) {
        const start = parseStopStart(inputs.date, stop.arrival_time);
        if (!start) continue;
        const end = new Date(start.getTime() + stop.duration_mins * 60_000);

        await Calendar.createEventAsync(calendarId, {
          title: `${stop.label}: ${stop.name}`,
          startDate: start,
          endDate: end,
          location: `${stop.name}, ${stop.area}, Accra`,
          notes: stop.why_this_fits,
        });
        added += 1;
      }

      if (!added) {
        const sample = itinerary.stops[0]?.arrival_time ?? "(no stops)";
        setToast(`Could not read the times on this plan (first was "${sample}").`);
        return;
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast(added === 1 ? "Added to your calendar" : `${added} stops added to your calendar`);
    } catch (e) {
      // The phone's own words. A generic sentence here fits every failure
      // equally badly and tells nobody what to do next.
      const said = (e as Error)?.message?.trim();
      setToast(said ? `Calendar said: ${said}` : "Could not add to your calendar.");
    }
  }

  /* ── the page (owner, 1 Jan 2027): one stop at a time, and the whole plan after the last ── */
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { session } = useAuth();
  const count = itinerary.stops.length;
  const fresh = Boolean(onClose);

  /*
   * Kept (2 Jan 2027). A plan just made opens here, with no page before it to
   * save it on, so the big button saves it and after that sends it. A handful
   * of confetti for that, whether it was saved at once or after signing in,
   * but not when it was only saved on the way to being sent.
   */
  const [fire, setFire] = useState(0);
  const quietly = useRef(false);
  const kept = useRef(Boolean(shareSlug));
  useEffect(() => {
    if (shareSlug && !kept.current && fresh && !quietly.current) {
      setFire((n) => n + 1);
      setToast("Saved. It's in Plans.");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    kept.current = Boolean(shareSlug);
    quietly.current = false;
  }, [shareSlug, fresh]);
  useEffect(() => {
    if (!fire) return;
    const t = setTimeout(() => setFire(0), 3200);
    return () => clearTimeout(t);
  }, [fire]);
  async function keep(on: "its own" | "the way" = "the way"): Promise<string | null> {
    quietly.current = on === "the way";
    const slug = await onSave();
    // Somebody not signed in has been asked to, and it is saved once they are.
    if (!slug && session) setToast("That didn't save. Check your connection and try again.");
    if (!slug) quietly.current = false;
    return slug;
  }
  // What the phone keeps clear at the foot.
  const clear = Math.max(insets.bottom + 5, 16);
  const [tall, setTall] = useState(() => height - ROAD - 9 - BUTTON - clear);
  const [footHigh, setFootHigh] = useState(9 + BUTTON + clear);

  // At the first stop; on the night, at the one it has reached; and where the question is once it is over.
  const [opens] = useState(() => (startLast ? count : autoShare ? 0 : Math.min(count, whereTheNightIs(inputs, itinerary)?.anchor ?? 0)));
  const [here, setHere] = useState(opens);
  // Where a tap is going: the stops passed on the way there are not arrived at.
  const going = useRef<number | null>(null);
  const [heading, setHeading] = useState(opens);
  const byHand = useRef(false);
  const pager = useAnimatedRef<Animated.ScrollView>();
  // An iPhone goes back to it each time it is another object.
  const [startAt] = useState(() => ({ x: opens * width, y: 0 }));
  useEffect(() => {
    if (!opens) return;
    const t = setTimeout(() => pager.current?.scrollTo({ x: opens * width, animated: false }), 0);
    return () => clearTimeout(t);
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [nextReady, setNextReady] = useState(opens + 1 >= count);
  const tell = useRef(onSeen);
  tell.current = onSeen;
  const onReady = useCallback(
    (i: number) => {
      if (i === opens) tell.current?.();
      if (i === opens + 1) setNextReady(true);
    },
    [opens]
  );
  // Read once, and it is out of the way: closed, or gone with the stop it came with. It is on the whole plan too.
  const [read, setRead] = useState(!news);
  useEffect(() => {
    if (here !== opens) setRead(true);
  }, [here, opens]);
  const hint = useSwipeHint({ on: focused && !covered && read && !autoShare && opens < count && !noteOpen && !flip, ready: nextReady });
  const { peek, touched, swiped } = hint;

  const x = useSharedValue(opens * width);
  const at = useDerivedValue(() => x.value / width + peek.value, [width]);
  const solids = useSharedValue<number[]>(Array.from({ length: count + 1 }, () => 0));
  const solid = useSolid(at, solids);
  const past = useIsSolid(solid);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -peek.value * width }] }), [width]);

  const arrive = useCallback(
    (i: number) => {
      if (going.current !== null && going.current !== i) return;
      going.current = null;
      setHere((was) => {
        if (was !== i) void Haptics.selectionAsync();
        return i;
      });
      setHeading(i);
      if (byHand.current) swiped();
      byHand.current = false;
    },
    [swiped]
  );
  const dragged = useCallback(() => {
    going.current = null;
    byHand.current = true;
  }, []);
  const stopped = useCallback((i: number) => {
    going.current = null;
    byHand.current = false;
    setHere(i);
    setHeading(i);
  }, []);
  const scrolled = useAnimatedScrollHandler(
    {
      onScroll: (e) => void (x.value = e.contentOffset.x),
      onBeginDrag: () => runOnJS(dragged)(),
      onMomentumEnd: (e) => runOnJS(stopped)(Math.round(e.contentOffset.x / width)),
    },
    [width, dragged, stopped]
  );
  useAnimatedReaction(
    () => Math.round(x.value / width),
    (i, was) => {
      if (was !== null && was !== i) runOnJS(arrive)(i);
    },
    [width, arrive]
  );

  const [rewind, setRewind] = useState({ i: -1, n: 0 });
  function go(to: number) {
    const i = Math.max(0, Math.min(count, to));
    touched();
    setFlip(null);
    // Already there: back to the top of it.
    if (i === here) return setRewind((was) => ({ i, n: was.n + 1 }));
    going.current = i;
    setHeading(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  }

  // The same for as long as the page is open, so a stop is drawn again only when it has changed.
  const latest = useRef<StopActs>(null!);
  latest.current = { swap: handleSwap, orders: handleOrdersChange, reserve: (i) => void handleReserve(i), turnBack: () => setFlip(null), say: setToast, go };
  const acts = useMemo<StopActs>(
    () => ({
      swap: (i) => latest.current.swap(i),
      orders: (i, orders) => latest.current.orders(i, orders),
      reserve: (i) => latest.current.reserve(i),
      turnBack: () => latest.current.turnBack(),
      say: (words) => latest.current.say(words),
      go: (i) => latest.current.go(i),
    }),
    []
  );

  // Android's own back button turns a stop back over before it leaves.
  useEffect(() => {
    if (!flip) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => (setFlip(null), true));
    return () => sub.remove();
  }, [flip]);
  // A swipe to the right is the stop before, and only from the first of them the way out. A plan just made is left by its buttons.
  useEffect(() => {
    if (!fresh) navigation.setOptions({ gestureEnabled: here === 0 && !flip });
  }, [navigation, fresh, here, flip]);

  const pages = itinerary.stops.map((s) => factsOf(s));
  const on = here < count ? pages[here] : null;
  const overPhoto = Boolean(on && on.images.length && !on.poster) && !flip;
  const ink = flip || !on ? c.text : overPhoto ? "#FFFFFF" : FIELD[look.id].ink;
  const clock = past || flip || !on ? (look.scheme === "dark" ? "light" : "dark") : ink === "#12100C" ? "dark" : "light";

  const day = longDate(inputs.date).replace(/^(\w{3})\w*,?/, "$1");
  const extra = pickup ? pickupTotal(pickup) : 0;
  const total = itinerary.est_total_ghs + extra;
  // As the plan stands now: a swap onto or off a place with no menu moves the range (budget.ts).
  const sure = liveConfidence(itinerary.stops, total, itinerary.price_confidence);
  const money: PlanMoney = {
    total,
    range: sure && !sure.exact && sure.low !== sure.high ? { low: sure.low, high: sure.high } : null,
    guessed: sure && !sure.exact ? sure.estimatedStops : [],
    budget: inputs.budget,
    rides: itinerary.transport_total_ghs,
    driving,
    note: itinerary.budget_note ?? null,
  };
  const over = total > inputs.budget;
  const road = useMemo<RoadStop[]>(
    () => [
      ...itinerary.stops.map((s, i) => ({ label: clockBare(s.arrival_time), aloud: `Stop ${i + 1}, ${s.event?.title ?? s.name}, ${clockSays(s.arrival_time)}` })),
      { label: ghs(total), aloud: `The whole plan, ${ghs(total)}`, over },
    ],
    [itinerary.stops, total, over]
  );

  const coming = responses.filter((r) => r.answer === "in");
  const answers = !responses.length ? null : coming.length === 1 ? `${coming[0].name?.trim().split(/\s+/)[0] ?? "1"} is in` : coming.length ? `${coming.length} are in` : responses.length === 1 ? "1 answer" : `${responses.length} answers`;

  const gone = inputs.date < new Date().toISOString().slice(0, 10) && !nightOn;
  const tonight = whenWord(inputs, itinerary);
  const before: { heading: string; lines: TodoLine[] }[] = gone
    ? []
    : [
        {
          heading: tonight === "this plan" ? "On the day" : tonight.charAt(0).toUpperCase() + tonight.slice(1),
          lines: [
            ...(nightOn ? [{ key: "next", icon: "sparkles" as const, title: "Where next?", sub: shakeAvailable() ? "Or shake your phone" : undefined, onPress: () => void whereNext() }] : []),
            ...(followable ? [{ key: "follow", icon: "lock.iphone" as const, title: "On your Lock Screen", on: following, onPress: () => void toggleFollow() }] : []),
          ],
        },
        {
          heading: "Before you go",
          lines: [
            // An errand and not a stop: it joins the total without taking a place in the evening.
            ...(giftsForOccasion(inputs.occasion).length
              ? [
                  pickup
                    ? {
                        key: "pickup",
                        icon: pickup.kind === "cake" ? ("birthday.cake.fill" as const) : ("leaf.fill" as const),
                        title: pickupLine(pickup),
                        sub: [ghs(pickupTotal(pickup)), pickup.message ? `"${pickup.message}"` : null, pickup.colour].filter(Boolean).join(" · "),
                        onPress: () => setPickupOpen(true),
                        onRemove: () => setPickup(null),
                      }
                    : { key: "pickup", icon: "leaf.fill" as const, title: giftsForOccasion(inputs.occasion).includes("cake") ? "Pick up flowers or a cake" : "Pick up flowers", onPress: () => setPickupOpen(true) },
                ]
              : []),
            ...(shareSlug
              ? [{ key: "note", icon: "pencil" as const, title: note ? "Your note" : "Add a note for them", sub: note ?? undefined, onPress: () => (setNoteMode("edit"), setNoteOpen(true)) }]
              : []),
            { key: "calendar", icon: "calendar", title: "Add to your calendar", onPress: () => void handleAddToCalendar() },
          ],
        },
      ];
  // The night's money, for a plan with company: both start from this plan.
  const bill: TodoLine[] =
    inputs.partySize >= 2
      ? [
          { key: "split", icon: "banknote", title: "Split the bill", onPress: () => (setBillSource(billFromPlan(inputs, itinerary)), router.push("/split")) },
          { key: "who", icon: "dice.fill", title: "Who pays?", onPress: () => (setBillSource(billFromPlan(inputs, itinerary)), router.push({ pathname: "/who-pays", params: { count: String(inputs.partySize) } })) },
        ]
      : [];
  const after: TodoLine[] = [
    ...(hideEditButton ? [] : [{ key: "edit", icon: "slider.horizontal.3" as const, title: fresh ? "Change my answers" : "Make another like this", onPress: onEdit }]),
    ...(footer || tier === "pro" ? [] : [{ key: "week", icon: "gift" as const, title: "A friend says they're in, and you get a free week of Pro" }]),
    { key: "safe", icon: "checkmark.shield", title: "Never send money over a call", sub: "Book with Reserve instead" },
  ];

  return (
    <View
      style={{ flex: 1, backgroundColor: c.background }}
      // Any finger on the page ends the showing of how it is swiped. Nothing is taken from what it landed on.
      onStartShouldSetResponderCapture={() => {
        touched();
        return false;
      }}
    >
      {focused && !covered ? <StatusBar style={clock} animated /> : null}
      <PlanBar
        top={insets.top}
        day={day}
        name={on ? on.title : itinerary.title}
        ink={ink}
        shadowed={overPhoto}
        solid={solid}
        past={past}
        fresh={fresh}
        answers={answers}
        chip={on && !overPhoto && !flip ? { bg: FIELD[look.id].button, ink: FIELD[look.id].onButton } : { bg: c.accent, ink: c.textOnBrand }}
        onEdit={onEdit}
        onClose={onClose ?? closeOrHome}
        onAnswers={() => go(count)}
      />

      <View
        style={{ flex: 1, overflow: "hidden" }}
        onLayout={(e) => {
          const now = Math.round(e.nativeEvent.layout.height);
          // With the keyboard up it is shorter for a moment, and nothing should be fitted to that.
          if (!Keyboard.isVisible() && Math.abs(now - tall) > 1) setTall(now);
        }}
      >
        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          scrollEnabled={!flip}
          bounces={false}
          overScrollMode="never"
          scrollsToTop={false}
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          contentOffset={startAt}
          scrollEventThrottle={16}
          onScroll={scrolled}
          style={{ flex: 1 }}
        >
          <Animated.View style={[{ flexDirection: "row", width: (count + 1) * width }, row]}>
            {itinerary.stops.map((stop, i) => (
              <StopPage
                key={i}
                look={look}
                stop={stop}
                previous={i > 0 ? itinerary.stops[i - 1] : null}
                i={i}
                width={width}
                tall={tall}
                top={insets.top}
                at={at}
                peek={peek}
                solids={solids}
                current={here === i}
                near={Math.abs(i - here) <= 1 || i === heading}
                mins={i < count - 1 ? (itinerary.hops[i]?.mins ?? null) : null}
                last={i === count - 1}
                reserving={reservingIndex === i}
                turned={flip?.index === i ? flip : null}
                // One thing at a time: how to swipe first, and how to swap once that is known.
                hintSwap={i === 0 && hint.needed === false}
                rewind={rewind.i === i ? rewind.n : 0}
                acts={acts}
                planKey={itinerary.plan_key}
                occasion={inputs.occasion}
                onReady={onReady}
              />
            ))}
            <WholePlan
              itinerary={itinerary}
              i={count}
              width={width}
              tall={tall}
              top={insets.top}
              near={here >= count - 1 || heading === count}
              current={here === count}
              rewind={rewind.i === count ? rewind.n : 0}
              day={day}
              party={forParty(inputs.partySize)}
              money={money}
              pickup={pickup ? { says: pickupLine(pickup), cost: pickupTotal(pickup) } : null}
              responses={responses}
              before={before}
              bill={bill}
              after={after}
              first={top}
              vibe={
                askVibe ? (
                  <View style={{ paddingHorizontal: EDGE }}>
                    {/* Keyed on the stops: a swap is a different evening, so it asks again. */}
                    <VibeCheck key={itinerary.stops.map((s) => s.venue_id ?? s.name).join("|")} inputs={inputs} itinerary={itinerary} />
                  </View>
                ) : null
              }
              offer={
                tier === "free" && !footer ? (
                  <View style={{ paddingHorizontal: EDGE, marginTop: 24 }}>
                    <TrialCard onStarted={() => setTier("pro")} />
                  </View>
                ) : null
              }
              solids={solids}
              onGo={go}
            />
          </Animated.View>
        </Animated.ScrollView>
      </View>

      <PlanRoad stops={road} at={at} here={here} onGo={acts.go} />
      <View onLayout={(e) => setFootHigh(e.nativeEvent.layout.height)}>
        {footer ?? (
          <PlanFoot
            bottom={clear}
            title={sendTitle}
            // What stops people sending a plan is the budget on show. The page they get has no prices on it.
            sub="The prices stay with you"
            saving={saving}
            surprise={session ? surprise : null}
            onSave={fresh && !shareSlug ? () => void keep("its own") : null}
            onSend={() => void handleShare()}
            onSurprise={() => void toggleSurprise(true)}
            onMail={() => void handleEmail()}
          />
        )}
      </View>
      {groups.sheet}

      <PickupSheet
        visible={pickupOpen}
        onClose={() => setPickupOpen(false)}
        occasion={inputs.occasion}
        date={inputs.date}
        startTime={inputs.startTime}
        onChoose={(choice) => {
          setPickup(choice);
          setToast(`Added. ${pickupLine(choice)}.`);
        }}
      />

      <NextSpotSheet
        visible={nextOpen}
        onClose={() => setNextOpen(false)}
        spot={spots[spotIndex] ?? null}
        loading={nextLoading}
        from={rideFrom}
        shakeHint={shakeAvailable()}
        onAnother={() => void whereNext()}
      />

      <NoteSheet
        visible={noteOpen}
        mode={noteMode}
        initial={note ?? ""}
        onClose={() => {
          setNoteOpen(false);
          setPendingSlug(null);
        }}
        onDone={(text) => void (noteMode === "edit" ? saveNoteOnly(text) : shareWith(text))}
        surprise={tier ? { on: surprise, locked: tier !== "pro", onToggle: () => void toggleSurprise() } : null}
      />
      <ProSheet visible={proOpen} onClose={() => setProOpen(false)} tier={tier ?? "free"} onPurchased={() => (setProOpen(false), setTier("pro"))} />

      {news && !read && !covered ? <PlanNews says={news} top={insets.top + BAR} onClose={() => setRead(true)} /> : null}
      <Toast message={toast} onDone={doneWithToast} lift={footHigh - insets.bottom + 12} />
      {fire ? <Confetti fire={fire} /> : null}
    </View>
  );
}

/** "5:30 PM" on a given ISO date to a real Date, or null if unparseable. */
function parseStopStart(isoDate: string, arrival: string): Date | null {
  const m = arrival.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;

  let hour = Number(m[1]);
  const mins = Number(m[2]);
  const meridiem = m[3]?.toUpperCase();

  if (meridiem === "PM" && hour !== 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;

  const [y, mo, d] = isoDate.split("-").map(Number);
  return new Date(y, mo - 1, d, hour, mins, 0, 0);
}

/**
 * Long enough for a sheet to finish going away.
 *
 * iOS refuses to present one modal over another, and there is no promise to
 * await for a React Native Modal's dismissal on both platforms: onDismiss is
 * iOS only. So this waits out the animation, after the interaction queue has
 * drained, which is the part that actually matters on a slower phone.
 */
function waitForModalToClose(): Promise<void> {
  return new Promise((resolve) => {
    InteractionManager.runAfterInteractions(() => setTimeout(resolve, 320));
  });
}

/**
 * A number in the form wa.me wants: country code, digits only.
 *
 * Numbers are recorded the way a poster prints them, and a Ghanaian one is
 * usually written with the leading 0 in place of 233. wa.me given 0244...
 * opens a chat with nobody.
 */
function waNumber(raw: string | null | undefined): string | null {
  const d = raw?.replace(/\D/g, "") ?? "";
  if (!d) return null;
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0") && d.length === 10) return `233${d.slice(1)}`;
  return d.length >= 10 ? d : null;
}
