import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, LayoutAnimation, Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { PressScale, Rise } from "../../src/components/motion";
import { Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../src/components/Text";
import { Symbol } from "../../src/components/Symbol";
import { StopGallery } from "../../src/components/plan/StopGallery";
import { LinearGradient } from "expo-linear-gradient";
import { Paywall } from "../../src/components/chat/Paywall";
import { PaySafely } from "../../src/components/PaySafely";
import { ItemSheet, availability } from "../../src/components/venue/ItemSheet";
import { GUTTER, HAIRLINE, radius, space } from "../../src/theme";
import { useTheme } from "../../src/lib/useTheme";
import { notice } from "../../src/lib/pop";
import { ghs, instagramUrl, uberRideLink } from "../../src/lib/format";
import { priceLine, useFacts } from "../../src/lib/venueFacts";
import { OCCASIONS } from "../../src/lib/planConstants";
import { fetchMenu, fetchMyRecommendations, fetchPhotoCredit, fetchVenue, isFeaturedToday, setRecommendation, type VenueDetail } from "../../src/lib/data";
import { Alert } from "react-native";
import { router } from "expo-router";
import { track } from "../../src/lib/signals";
import { fetchAllowance } from "../../src/lib/chat";
import { useAuth } from "../../src/lib/useAuth";
import { VenueReviews } from "../../src/components/venue/VenueReviews";
import { VENUE_KIND } from "../../src/lib/venueKinds";
import type { MenuItem } from "../../src/lib/types";
import type { SymbolViewProps } from "expo-symbols";
import { SkeletonMenu, SkeletonVenue } from "../../src/components/Skeleton";
import { MENUS_FREE_LABEL, SAY_MENUS_FREE_UNTIL, menusFree } from "../../src/lib/freeMenus";
import { fold } from "../../src/lib/fold";
import { useLook } from "../../src/lib/appearance";
import { myStarIds, setStar } from "../../src/lib/stars";
import { ProSheet } from "../../src/components/profile/ProSheet";
import { SITE_URL } from "../../src/lib/site";
import { ShowingHere } from "../../src/components/films/ShowingHere";
import { shareLink } from "../../src/lib/share";
import { useSendOrShare } from "../../src/components/groups/SendToGroupSheet";
import { homeBackOption } from "../../src/components/HomeBack";

// Links people see go to the site's own name (site.ts).
const WEB_URL = SITE_URL;

const CATEGORY_LABEL: Record<string, string> = {
  main: "Mains",
  starter: "Starters",
  dessert: "Desserts",
  drink: "Drinks",
  activity: "Things to do",
  other: "Extras",
};
/* An activity venue's list leads with what you do there, not with its snacks. */
const FOOD_ORDER = ["main", "starter", "dessert", "drink", "activity", "other"];
const ACTIVITY_ORDER = ["activity", "other", "main", "starter", "dessert", "drink"];
/** Past this many items the menu gets a search box. */
const SEARCHABLE = 20;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const BEST_FOR_LABEL: Record<string, string> = {
  ...Object.fromEntries(OCCASIONS.map((o) => [o.id, o.title])),
  casual_hangout: "Casual hangout",
};

/** A Ghanaian number in the form wa.me wants. */
function waNumber(raw: string | null): string | null {
  const d = raw?.replace(/\D/g, "") ?? "";
  if (!d) return null;
  if (d.startsWith("0") && d.length === 10) return `233${d.slice(1)}`;
  return d.length >= 10 ? d : null;
}

/**
 * One venue, in full.
 *
 * Laid out in the order people use it: is this the place (pictures, name,
 * what it is, what it costs, open today), how do I get or book it (one row of
 * buttons), what is it like (a line of chips), and what do I order (the menu,
 * by category, each item opening its own sheet). Hours fold into one line
 * with the week behind it.
 *
 * The top is free for everybody: pictures, name, kind, price, rating, hours
 * today, the description, and the map and Uber buttons, because that is what
 * the list already promised and getting there is not a premium feature. Pro
 * opens the rest: the menu with prices and details, calling, booking and
 * messaging, and the notes on who it suits.
 *
 * Reviews and "most liked" arrive with the recommendations that fill them;
 * an empty heading is a promise the page cannot keep.
 */
export default function VenuePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [venue, setVenue] = useState<VenueDetail | null | undefined>(undefined);
  const prices = useFacts()?.prices;
  const [pro, setPro] = useState<boolean | null>(null);
  /** On the Featured shelf today, which opens the page for everybody. */
  const [featured, setFeatured] = useState<boolean | null>(null);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [hoursOpen, setHoursOpen] = useState(false);
  const [item, setItem] = useState<MenuItem | null>(null);
  // Starred by this account (0103), and the Pro sheet when a free account is at its ten.
  const [starred, setStarred] = useState(false);
  const [proSheet, setProSheet] = useState(false);
  const groups = useSendOrShare();
  // A free-licensed cover's author and licence, shown on the photo as the licence asks (0105).
  const [photoCredit, setPhotoCredit] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void fetchPhotoCredit(id).then((c) => on && setPhotoCredit(c));
    return () => {
      on = false;
    };
  }, [id]);
  useEffect(() => {
    let on = true;
    void myStarIds().then((ids) => on && setStarred(ids.has(id)));
    return () => {
      on = false;
    };
  }, [id, session?.user.id]);
  // Item -> whether this account's recommendation counts publicly.
  const [mine, setMine] = useState<Map<string, boolean>>(new Map());

  useEffect(() => {
    let active = true;
    fetchVenue(id)
      .then((v) => active && setVenue(v))
      .catch(() => active && setVenue(null));
    isFeaturedToday(id)
      .then((f) => active && setFeatured(f))
      .catch(() => active && setFeatured(false));
    return () => {
      active = false;
    };
  }, [id]);

  // Time spent here, sent when they leave: part of the venue's pull (signals.ts).
  useEffect(() => {
    const opened = Date.now();
    return () => track("venue_viewed", id, { value: Math.min(Date.now() - opened, 3_600_000) });
  }, [id]);

  const checkPro = useCallback(async () => {
    const a = await fetchAllowance().catch(() => null);
    setPro(a?.tier === "pro");
  }, []);

  useEffect(() => {
    void checkPro();
  }, [checkPro, session?.user.id]);

  /*
   * Pro, the free months (see freeMenus), or a venue on the Featured shelf
   * today: the full page in each case. The paywall below only ever shows to
   * somebody who is none of these, and only once both answers are in.
   */
  const freeMonth = menusFree();
  const open = pro === true || freeMonth || featured === true;
  const deciding = !open && (pro === null || featured === null);

  useEffect(() => {
    if (!open || menu) return;
    let active = true;
    fetchMenu(id)
      .then((m) => {
        if (!active) return;
        setMenu(m);
        void fetchMyRecommendations(m.map((x) => x.id)).then((s) => active && setMine(s));
      })
      .catch(() => active && setMenu([]));
    return () => {
      active = false;
    };
  }, [open, id, menu]);

  /*
   * Shown straight away and put back if the database says no: waiting on a
   * round trip before a thumb lights up reads as the tap not having landed.
   */
  async function recommend(target: MenuItem, on: boolean) {
    const wasCounted = mine.get(target.id) ?? false;
    const apply = (mark: boolean | null, countDelta: number) => {
      const fix = (m: MenuItem) =>
        m.id === target.id ? { ...m, recommend_count: Math.max(0, (m.recommend_count ?? 0) + countDelta) } : m;
      if (countDelta) {
        setMenu((cur) => (cur ? cur.map(fix) : cur));
        setItem((cur) => (cur ? fix(cur) : cur));
      }
      setMine((cur) => {
        const next = new Map(cur);
        if (mark === null) next.delete(target.id);
        else next.set(target.id, mark);
        return next;
      });
    };
    // Lit straight away; the count only moves once the database says it counts.
    apply(on ? false : null, on ? 0 : wasCounted ? -1 : 0);
    const result = await setRecommendation(target.id, id, on);
    if (result === "counted") return apply(true, 1);
    if (result === "favourite") {
      notice(
        "Saved to your favourites",
        "Recommendations count toward the public number once you have planned a visit here, so the number only reflects people who went. Plan a visit, then recommend it after."
      );
      return;
    }
    if (result === "removed") return;
    // Put back what was there.
    apply(on ? null : wasCounted, on ? 0 : wasCounted ? 1 : 0);
    if (result === "account") {
      notice("Sign in to recommend", "Recommendations come from accounts, one each, so the counts stay honest.", [
        { text: "Not now", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/login") },
      ]);
    } else {
      notice("Could not save that", "Try again in a moment.");
    }
  }

  const isActivity = venue?.type === "activity" || venue?.type === "outdoor";

  const scrollY = useRef(new Animated.Value(0)).current;
  const [nameInBar, setNameInBar] = useState(false);

  const categories = useMemo(() => {
    const order = isActivity ? ACTIVITY_ORDER : FOOD_ORDER;
    const present = new Set((menu ?? []).map((m) => m.category));
    return order.filter((k) => present.has(k as MenuItem["category"]));
  }, [menu, isActivity]);

  const current = tab && categories.includes(tab) ? tab : categories[0] ?? null;
  // What people here liked, across the whole menu: the answer to "what should I get".
  const liked = useMemo(
    () =>
      (menu ?? [])
        .filter((m) => (m.recommend_count ?? 0) > 0)
        .sort((a, b) => (b.recommend_count ?? 0) - (a.recommend_count ?? 0))
        .slice(0, 8),
    [menu]
  );
  const needle = fold(query.trim());
  /*
   * A search looks through the whole menu, not just the open tab: somebody
   * typing "jollof" should not have to guess which heading it sits under.
   */
  const shown = useMemo(() => {
    const all = menu ?? [];
    const list = needle
      ? all.filter((m) => fold(m.name).includes(needle) || fold(m.notes ?? "").includes(needle))
      : all.filter((m) => m.category === current);
    return [...list].sort((a, b) => Number(a.price_ghs) - Number(b.price_ghs));
  }, [menu, needle, current]);

  if (venue === undefined) {
    return (
      <SkeletonVenue />
    );
  }
  if (venue === null) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, justifyContent: "center", padding: GUTTER }}>
        <Text variant="body" tone="secondary" center>
          We could not find this place. It may have closed or been taken down.
        </Text>
      </View>
    );
  }

  const images = [venue.image_url, ...venue.gallery_urls].filter((u): u is string => Boolean(u));
  // What the bill adds, said plainly where it is known.
  const charges = [
    venue.service_charge_pct ? `a ${venue.service_charge_pct}% service charge` : null,
    venue.tax_added_pct ? `${venue.tax_added_pct}% VAT and levies` : null,
  ].filter(Boolean) as string[];
  const instagram = instagramUrl(venue.instagram_handle);
  const dial = venue.phone?.replace(/[^\d+]/g, "") || null;
  const whatsapp = waNumber(venue.whatsapp_phone);
  const maps =
    venue.google_maps_url ??
    `https://maps.apple.com/?q=${encodeURIComponent(`${venue.name} ${venue.area ?? ""} ${venue.city ?? "Accra"}`)}`;
  // The same figure its card on the Venues list has, from its menu.
  const price = prices?.[venue.id] ?? null;

  // Google's weekly lines read "Monday: 9:00 AM – 10:00 PM"; today's is the headline.
  const todayName = WEEKDAYS[new Date().getDay()];
  const todayLine = venue.opening_hours_text?.find((l) => l.startsWith(todayName));
  const todayHours = todayLine ? todayLine.slice(todayLine.indexOf(":") + 1).trim() : null;

  const actions: { icon: SymbolViewProps["name"]; label: string; onPress: () => void; pro?: boolean }[] = [];
  if (dial) actions.push({ icon: "phone.fill", label: "Call", onPress: () => void Linking.openURL(`tel:${dial}`), pro: true });
  if (venue.booking_url)
    actions.push({ icon: "calendar.badge.plus", label: "Book", onPress: () => void Linking.openURL(venue.booking_url!), pro: true });
  else if (whatsapp)
    actions.push({ icon: "message.fill", label: "WhatsApp", onPress: () => void Linking.openURL(`https://wa.me/${whatsapp}`), pro: true });
  actions.push({ icon: "map.fill", label: "Directions", onPress: () => void Linking.openURL(maps) });
  actions.push({ icon: "car.fill", label: "Uber", onPress: () => void Linking.openURL(uberRideLink(venue)) });
  if (instagram) actions.push({ icon: "camera.fill", label: "Instagram", onPress: () => void Linking.openURL(instagram), pro: true });
  const toggleStar = () => {
    const next = !starred;
    setStarred(next);
    void Haptics.selectionAsync();
    void setStar(id, next).then((r) => {
      if (r === "ok") return;
      setStarred(!next);
      if (r === "signed_out") router.push("/login");
      else if (r === "limit") setProSheet(true);
      else notice("That didn't save", "Check your connection and try again.");
    });
  };
  // A link that shows the name and a picture to anybody, and the place itself only in the app (/v/<id>).
  const share = () => groups.offer({ kind: "venue", id, name: venue.name }, () => void shareLink(`${venue.name} on Duro!`, `${WEB_URL}/v/${id}`));
  /* Star and Share, small (owner: "not as that big circle"): on the photo's top corner, or in the bar with no photo. */
  const cornerIcons = (onPhoto: boolean) => (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {[
        { icon: (starred ? "star.fill" : "star") as SymbolViewProps["name"], label: starred ? "Unstar" : "Star", onPress: toggleStar, on: starred },
        { icon: "square.and.arrow.up" as SymbolViewProps["name"], label: "Share", onPress: share, on: false },
      ].map((b) => (
        <Pressable
          key={b.label}
          accessibilityRole="button"
          accessibilityLabel={b.label}
          hitSlop={8}
          onPress={b.onPress}
          style={({ pressed }) => ({
            width: 32,
            height: 32,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: onPhoto ? "rgba(0,0,0,0.38)" : "transparent",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Symbol name={b.icon} size={15} weight="semibold" color={b.on ? look.primary : onPhoto ? "#FFFFFF" : c.accent} />
        </Pressable>
      ))}
    </View>
  );
  // The same rule as the menu: the free months promise booking, so the buttons come with it.
  const usable = actions.filter((a) => !a.pro || open);

  const chips: { icon: SymbolViewProps["name"]; text: string }[] = [];
  // First, because at a club it is the question. Unknown says nothing rather than "free".
  // Not twice: a place you pay to walk into has it at the top, as its price.
  if (venue.entry_fee_ghs != null && !(price && ("entry" in price || "free" in price)))
    chips.push({ icon: "ticket", text: venue.entry_fee_ghs > 0 ? `Entry GHS ${venue.entry_fee_ghs}` : "Free entry" });
  for (const b of venue.best_for) chips.push({ icon: "heart", text: BEST_FOR_LABEL[b] ?? b.replace(/_/g, " ") });
  for (const t of venue.vibe_tags.slice(0, 4)) chips.push({ icon: "sparkles", text: t[0].toUpperCase() + t.slice(1) });
  for (const k of venue.cuisines) chips.push({ icon: "fork.knife", text: k[0].toUpperCase() + k.slice(1) });
  if (venue.dress_code) chips.push({ icon: "tshirt", text: venue.dress_code });
  if (venue.max_party_size) chips.push({ icon: "person.3", text: `Groups up to ${venue.max_party_size}` });
  if (venue.reservation_required) chips.push({ icon: "calendar", text: "Book ahead" });
  // Only what somebody asked the venue. Null is "nobody has asked", not "no".
  if (venue.has_vegetarian_options === true) chips.push({ icon: "leaf", text: "Vegetarian options" });

  return (
    <>
      {/* The name moves up into the bar once it has scrolled out of sight. */}
      <Stack.Screen options={{ title: nameInBar ? venue.name : "", headerRight: images.length ? undefined : () => cornerIcons(false), ...homeBackOption() }} />
      <Animated.ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
            const past = e.nativeEvent.contentOffset.y > (images.length ? 300 : 60);
            if (past !== nameInBar) setNameInBar(past);
          },
        })}
      >
        {/*
          The photo stretches when pulled down and drifts at half speed as the
          page scrolls, so the page feels like it has depth rather than being a
          flat list that happens to start with a picture.
        */}
        {images.length ? (
          <Animated.View
            style={{
              transform: [
                { translateY: scrollY.interpolate({ inputRange: [-200, 0, 400], outputRange: [-100, 0, 200], extrapolateRight: "clamp" }) },
                { scale: scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.5, 1], extrapolateRight: "clamp" }) },
              ],
            }}
          >
            <StopGallery images={images} alt={venue.name} />
            <View style={{ position: "absolute", top: 12, right: GUTTER }}>{cornerIcons(true)}</View>
            {photoCredit ? (
              <Text
                numberOfLines={1}
                style={{
                  position: "absolute",
                  top: 20,
                  left: GUTTER,
                  right: 110,
                  fontSize: 10,
                  color: "rgba(255,255,255,0.88)",
                  textShadowColor: "rgba(0,0,0,0.6)",
                  textShadowRadius: 3,
                }}
              >
                {photoCredit}
              </Text>
            ) : null}
            {/* The photo fades into the page, and the name sits on the fade (redesign). */}
            <LinearGradient
              pointerEvents="none"
              colors={["transparent", c.background]}
              style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 150 }}
            />
          </Animated.View>
        ) : null}

        {/* ── Is this the place ── */}
        <Rise style={{ paddingHorizontal: GUTTER, paddingTop: space.lg, gap: space.xs, marginTop: images.length ? -84 : 0 }}>
          <Text variant="eyebrow" tone="tint" uppercase>
            {[VENUE_KIND[venue.type] ?? venue.type, venue.area].filter(Boolean).join(" · ")}
          </Text>
          <Text variant="largeTitle">{venue.name}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }}>
            {price ? <Pill icon="banknote" text={priceLine(price)} /> : null}
            {venue.place_rating ? (
              <Pill
                icon="star.fill"
                text={`${venue.place_rating.toFixed(1)}${venue.place_rating_count ? ` (${venue.place_rating_count.toLocaleString()})` : ""}`}
              />
            ) : null}
            {todayHours ? <Pill icon="clock" text={`Today ${todayHours}`} /> : null}
          </View>
        </Rise>

        {/* ── Get there, book it ── */}
        <Rise
          delay={90}
          style={{
            flexDirection: "row",
            justifyContent: "space-around",
            marginHorizontal: GUTTER,
            marginTop: space.lg,
            paddingVertical: space.sm,
          }}
        >
          {usable.map((a, i) => (
            <PressScale
              key={a.label}
              onPress={a.onPress}
              accessibilityRole="button"
              accessibilityLabel={a.label}
              to={0.88}
              style={{ alignItems: "center", gap: space.xs, minWidth: 56 }}
            >
              <Rise delay={160 + i * 60} distance={10}>
              <View
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 27,
                  backgroundColor: i === 0 ? look.primary : look.tile,
                  borderWidth: i === 0 ? 0 : 1,
                  borderColor: look.tileEdge,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Symbol name={a.icon} size={21} color={i === 0 ? look.onPrimary : c.text} />
              </View>
              </Rise>
              <Text variant="caption" weight="600">
                {a.label}
              </Text>
            </PressScale>
          ))}
        </Rise>

        {/* Beside the ways to reach them: never pay over a call. */}
        {usable.some((a) => a.label === "Call" || a.label === "WhatsApp" || a.label === "Book") ? (
          <PaySafely where="venue" style={{ marginHorizontal: GUTTER, marginTop: space.lg }} />
        ) : null}

        {venue.description ? (
          <Rise delay={180}>
            <Text variant="body" style={{ paddingHorizontal: GUTTER, marginTop: space.lg }}>
              {venue.description}
            </Text>
          </Rise>
        ) : null}

        {/* A cinema's page says what is on there (owner, 26 Dec 2026). */}
        {/silverbird|cinema/i.test(venue.name) ? <ShowingHere venueId={id} /> : null}

        {deciding ? (
          <SkeletonMenu rows={5} />
        ) : !open ? (
          <View style={{ paddingHorizontal: GUTTER, gap: space.md, marginTop: space.xl }}>
            {/* The paywall lists what is behind it, because "Unlock" alone asks somebody to pay for a surprise. */}
            <Paywall tier="free" reason="venue" onPurchased={() => void checkPro()} />
          </View>
        ) : (
          <>
            {/* Said where it is given, so the end of it is no surprise. */}
            {SAY_MENUS_FREE_UNTIL && freeMonth && pro !== true ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.sm,
                  marginHorizontal: GUTTER,
                  marginTop: space.lg,
                  paddingHorizontal: space.md,
                  paddingVertical: space.sm,
                  borderRadius: radius.row,
                  backgroundColor: c.accentSoft,
                }}
              >
                <Symbol name="gift.fill" size={15} color={c.accent} />
                <Text variant="footnote" style={{ flex: 1, color: c.accent }}>
                  Menus, hours and booking are free for everyone until {MENUS_FREE_LABEL}. Recommend what you love.
                </Text>
              </View>
            ) : null}

            {/* ── What it is like ── */}
            {chips.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingHorizontal: GUTTER, marginTop: space.lg }}>
                {chips.map((ch, i) => (
                  <Rise key={ch.text} delay={240 + i * 35} distance={8}>
                    <Pill icon={ch.icon} text={ch.text} quiet />
                  </Rise>
                ))}
              </View>
            ) : null}

            {/* ── Would you go back, and reviews (0120) ── */}
            <View style={{ marginTop: space.xl }}>
              <VenueReviews venueId={id} venueName={venue.name} signedIn={Boolean(session && !session.user.is_anonymous)} />
            </View>

            {/* ── What to order ── */}
            <Rise delay={300} style={{ marginTop: space.xl }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  paddingHorizontal: GUTTER,
                }}
              >
                <Text variant="title2">{isActivity ? "Prices" : "Menu"}</Text>
                {menu?.length ? (
                  <Text variant="footnote" tone="secondary">
                    {menu.length} item{menu.length === 1 ? "" : "s"}
                  </Text>
                ) : null}
              </View>

              {menu === null ? (
                <SkeletonMenu />
              ) : menu.length === 0 ? (
                <Text variant="body" tone="secondary" style={{ paddingHorizontal: GUTTER, marginTop: space.sm }}>
                  We're working on getting their menu.
                </Text>
              ) : (
                <>
                  {liked.length && !needle ? (
                    <View style={{ marginTop: space.md }}>
                      <Text variant="eyebrow" tone="secondary" uppercase style={{ paddingHorizontal: GUTTER }}>
                        Most recommended
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, paddingTop: space.sm }}
                      >
                        {liked.map((m) => (
                          <PressScale
                            key={m.id}
                            onPress={() => setItem(m)}
                            style={{
                              width: 150,
                              borderRadius: radius.card,
                              backgroundColor: c.backgroundElement,
                              overflow: "hidden",
                            }}
                          >
                            {m.image_url ? (
                              <Image source={{ uri: m.image_url }} style={{ width: 150, height: 96 }} contentFit="cover" />
                            ) : null}
                            <View style={{ padding: space.md, gap: 2 }}>
                              <Text variant="footnote" weight="600" numberOfLines={2}>
                                {m.name}
                              </Text>
                              <Text variant="footnote" tabular>
                                {ghs(Number(m.price_ghs))}
                              </Text>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                                <Symbol name="hand.thumbsup.fill" size={11} color={c.accent} />
                                <Text variant="caption" tone="tint">
                                  {m.recommend_count}
                                </Text>
                              </View>
                            </View>
                          </PressScale>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null}

                  {menu.length > SEARCHABLE ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: space.sm,
                        marginHorizontal: GUTTER,
                        marginTop: space.md,
                        height: 40,
                        paddingHorizontal: space.md,
                        borderRadius: radius.row,
                        backgroundColor: c.backgroundElement,
                      }}
                    >
                      <Symbol name="magnifyingglass" size={15} color={c.textSecondary} />
                      <TextInput
                        value={query}
                        onChangeText={setQuery}
                        placeholder={`Search ${menu.length} items`}
                        placeholderTextColor={c.textSecondary}
                        clearButtonMode="while-editing"
                        autoCorrect={false}
                        returnKeyType="search"
                        style={{ flex: 1, color: c.text, fontSize: 16 }}
                      />
                    </View>
                  ) : null}

                  {!needle && categories.length > 1 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, paddingTop: space.md }}
                    >
                      {categories.map((k) => {
                        const on = k === current;
                        const n = menu.filter((m) => m.category === k).length;
                        return (
                          <PressScale
                            key={k}
                            onPress={() => setTab(k)}
                            accessibilityState={{ selected: on }}
                            to={0.92}
                            style={{
                              paddingHorizontal: space.md,
                              paddingVertical: space.sm,
                              borderRadius: radius.pill,
                              backgroundColor: on ? c.accent : c.backgroundElement,
                              shadowColor: c.accent,
                              shadowOpacity: on ? 0.3 : 0,
                              shadowRadius: 8,
                              shadowOffset: { width: 0, height: 3 },
                            }}
                          >
                            <Text variant="footnote" weight="600" tone={on ? "onTint" : "label"}>
                              {CATEGORY_LABEL[k] ?? k} {n}
                            </Text>
                          </PressScale>
                        );
                      })}
                    </ScrollView>
                  ) : null}

                  <View style={{ marginTop: space.sm }}>
                    {/* Re-dealt with a stagger when the category or the search changes. */}
                    {shown.map((m, i) => (
                      <Rise key={m.id} delay={Math.min(i, 8) * 40} distance={10} trigger={`${current}|${needle}`}>
                        <MenuRow item={m} first={i === 0} onPress={() => setItem(m)} />
                      </Rise>
                    ))}
                    {needle && !shown.length ? (
                      <Text variant="body" tone="secondary" style={{ paddingHorizontal: GUTTER, marginTop: space.md }}>
                        Nothing on the menu matches “{query.trim()}”.
                      </Text>
                    ) : null}
                  </View>

                  <Text variant="caption" tone="tertiary" style={{ paddingHorizontal: GUTTER, marginTop: space.md }}>
                    {charges.length
                      ? `Menu prices. The bill here adds ${charges.join(" and ")}, and plans count it.`
                      : "Menu prices. Some places add taxes or a service charge to the bill."}
                  </Text>
                </>
              )}
            </Rise>

            {/* ── Hours, folded ── */}
            <Pressable
              onPress={() => {
                // The week unfolds rather than appearing.
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setHoursOpen(!hoursOpen);
              }}
              disabled={!venue.opening_hours_text?.length}
              style={{
                marginHorizontal: GUTTER,
                marginTop: space.xl,
                padding: space.lg,
                borderRadius: radius.card,
                backgroundColor: c.backgroundElement,
                gap: space.sm,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Symbol name="clock" size={16} color={c.accent} />
                <Text variant="headline" style={{ flex: 1 }}>
                  {venue.opening_hours_text?.length ? (todayHours ? `Today ${todayHours}` : "Opening hours") : "Hours"}
                </Text>
                {venue.opening_hours_text?.length ? (
                  <Symbol name={hoursOpen ? "chevron.up" : "chevron.down"} size={13} color={c.textTertiary} />
                ) : null}
              </View>
              {!venue.opening_hours_text?.length ? (
                // Not "closed": nobody has recorded them.
                <Text variant="footnote" tone="secondary">
                  We do not have their hours. Worth calling before you go.
                </Text>
              ) : hoursOpen ? (
                venue.opening_hours_text.map((line) => {
                  const [day, ...rest] = line.split(":");
                  const today = day === todayName;
                  return (
                    <View key={line} style={{ flexDirection: "row", justifyContent: "space-between", gap: space.md }}>
                      <Text variant="footnote" weight={today ? "700" : "400"}>
                        {day}
                      </Text>
                      <Text variant="footnote" tone={today ? "label" : "secondary"} weight={today ? "700" : "400"} tabular>
                        {rest.join(":").trim()}
                      </Text>
                    </View>
                  );
                })
              ) : null}
            </Pressable>
          </>
        )}
      </Animated.ScrollView>

      <ItemSheet
        item={item}
        venueName={venue.name}
        onClose={() => setItem(null)}
        recommended={item ? mine.has(item.id) : false}
        favouriteOnly={item ? mine.get(item.id) === false : false}
        onRecommend={item ? (on) => void recommend(item, on) : undefined}
      />
      <ProSheet visible={proSheet} onClose={() => setProSheet(false)} tier="free" onPurchased={() => (setProSheet(false), void checkPro())} />
      {groups.sheet}
    </>
  );
}

/** One line on the menu: name, the start of its description, when it applies, the price. */
function MenuRow({ item, first, onPress }: { item: MenuItem; first: boolean; onPress: () => void }) {
  const c = useTheme();
  const look = useLook();
  const when = availability(item);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${ghs(Number(item.price_ghs))}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingHorizontal: GUTTER,
        paddingVertical: space.md,
        borderTopWidth: first ? 0 : HAIRLINE,
        borderTopColor: look.tileEdge,
        backgroundColor: pressed ? c.backgroundSunken : "transparent",
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">
          {item.name}
        </Text>
        {item.notes ? (
          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            {item.notes}
          </Text>
        ) : null}
        {when ? (
          <Text variant="caption" tone="tint">
            {when}
          </Text>
        ) : null}
        {(item.recommend_count ?? 0) > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Symbol name="hand.thumbsup.fill" size={11} color={c.accent} />
            <Text variant="caption" tone="tint">
              Recommended by {item.recommend_count} who went
            </Text>
          </View>
        ) : null}
        <Text variant="callout" weight="700" tabular style={{ marginTop: 4, color: look.colors.accent }}>
          {ghs(Number(item.price_ghs))}
        </Text>
      </View>
      {item.image_url ? (
        <Image
          source={{ uri: item.image_url }}
          style={{ width: 84, height: 84, borderRadius: 20, backgroundColor: c.skeleton }}
          contentFit="cover"
          transition={150}
        />
      ) : null}
      <Symbol name="chevron.right" size={12} color={c.textTertiary} />
    </Pressable>
  );
}

function Pill({ icon, text, quiet }: { icon: SymbolViewProps["name"]; text: string; quiet?: boolean }) {
  const c = useTheme();
  const look = useLook();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: space.md,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: "transparent",
        borderWidth: 1,
        borderColor: quiet ? look.tileEdge : look.colors.borderStrong,
      }}
    >
      <Symbol name={icon} size={12} color={quiet ? c.textSecondary : c.accent} />
      <Text variant="footnote" tone={quiet ? "secondary" : "label"}>
        {text}
      </Text>
    </View>
  );
}
