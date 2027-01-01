import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../../src/components/look";
import { Paywall } from "../../src/components/chat/Paywall";
import { ShowingHere } from "../../src/components/films/ShowingHere";
import { useSendOrShare } from "../../src/components/groups/SendToGroupSheet";
import { PhotoViewer } from "../../src/components/plan/PhotoViewer";
import { ProSheet } from "../../src/components/profile/ProSheet";
import { GoodToKnow } from "../../src/components/venue/GoodToKnow";
import { ItemSheet } from "../../src/components/venue/ItemSheet";
import { BAR, VenueBar, VenueFoot, barAt, usePast } from "../../src/components/venue/VenueBar";
import { HeldKind, VenueMenu, menuWords, useMenuState } from "../../src/components/venue/VenueMenu";
import { VenueReviews } from "../../src/components/venue/VenueReviews";
import { EDGE, VenueTop, topInk, topShape, type TopAction, type TopFacts } from "../../src/components/venue/VenueTop";
import { VenueComing, VenueMissing } from "../../src/components/venue/VenueWaiting";
import { useLook } from "../../src/lib/appearance";
import { fetchAllowance } from "../../src/lib/chat";
import { fetchMenu, fetchMyRecommendations, fetchPhotoCredit, fetchVenue, isFeaturedToday, isWhole, setRecommendation, venueSeen, type VenueDetail, type VenueFace } from "../../src/lib/data";
import { instagramUrl, uberRideLink } from "../../src/lib/format";
import { menusFree } from "../../src/lib/freeMenus";
import { doorShort } from "../../src/lib/hours";
import { fitName, withoutBranch } from "../../src/lib/nameFit";
import { chooseAction, notice } from "../../src/lib/pop";
import { keepRoundPlace } from "../../src/lib/roundPlace";
import { shareLink } from "../../src/lib/share";
import { track } from "../../src/lib/signals";
import { SITE_URL } from "../../src/lib/site";
import { myStarIds, setStar } from "../../src/lib/stars";
import { startNewPlan } from "../../src/lib/startPlan";
import type { MenuItem } from "../../src/lib/types";
import { useAuth } from "../../src/lib/useAuth";
import { priceLine, useFacts, type Facts } from "../../src/lib/venueFacts";
import { VENUE_KIND } from "../../src/lib/venueKinds";

const CINEMA = /silverbird|cinema/i;
/** What hours.ts says of a place that never shuts. */
const ALWAYS = "Open day and night";
/** How long the prices are waited for before the page does without them. */
const WAIT_FOR_PRICES = 2500;

/** A Ghanaian number in the form wa.me wants. */
function waNumber(raw: string | null): string | null {
  const d = raw?.replace(/\D/g, "") ?? "";
  if (!d) return null;
  if (d.startsWith("0") && d.length === 10) return `233${d.slice(1)}`;
  return d.length >= 10 ? d : null;
}

/** "Restaurant in La", "Spa in Ridge, Kumasi". Accra goes without saying. */
function whatAndWhere(v: VenueFace): string {
  const where = [v.area, v.city && v.city !== "Accra" && v.city !== v.area ? v.city : null].filter(Boolean).join(", ");
  const kind = CINEMA.test(v.name) ? "Cinema" : v.type ? (VENUE_KIND[v.type] ?? "") : "";
  return kind && where ? `${kind} in ${where}` : kind || where;
}

/** What is written across the top of a place with neither a photo nor a menu of its own: what it is known for, then where it is. */
function saidOf(v: VenueDetail, facts: Facts | null): string[] {
  const words = [facts?.about[v.id], facts?.menu[v.id]].flatMap((s) => s?.split(", ") ?? []);
  const all = [...words, ...v.cuisines, ...v.vibe_tags].map((w) => w.replace(/_/g, " ").replace(/(^|\s)([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase()));
  const out: string[] = [];
  // "Wing, wings" and "pool, swimming pool" are each said once.
  for (const w of all) if (w.length > 2 && !out.some((o) => o.toLowerCase().includes(w.toLowerCase()) || w.toLowerCase().includes(o.toLowerCase()))) out.push(w);
  return [...out.slice(0, 12), ...[v.area, v.city].filter((w): w is string => Boolean(w))];
}

/**
 * One place, in full (owner, 1 Jan 2027, of the layouts shown to them: "i
 * prefer this", and of the menu: "i like this menu style").
 *
 * In the order people use it: is this the place (its photo, its name, whether
 * it is open, what it comes to), go (a plan built round it, a table, the way
 * there), what to order (the menu by kind, each opening where it is), and what
 * is good to know. Only what we hold is said, and a button that would lead
 * nowhere is not there.
 */
export default function VenuePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { session } = useAuth();
  const top = insets.top;

  /* ── the place ── */
  // What the card it was tapped on already showed, until the rest is read.
  const [venue, setVenue] = useState<VenueFace | VenueDetail | null>(() => venueSeen(id));
  const [state, setState] = useState<"reading" | "read" | "gone" | "failed">("reading");
  const [attempt, setAttempt] = useState(0);
  const again = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let on = true;
    setState("reading");
    fetchVenue(id).then(
      (v) => {
        if (!on) return;
        if (v) setVenue(v);
        setState(v ? "read" : "gone");
      },
      () => on && setState("failed")
    );
    return () => {
      on = false;
    };
  }, [id, attempt]);
  const whole = isWhole(venue) ? venue : null;

  // A free-licensed cover's author and licence, shown on the photo as the licence asks (0105).
  const [credit, setCredit] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void fetchPhotoCredit(id).then((said) => on && setCredit(said));
    return () => {
      on = false;
    };
  }, [id]);

  // Time spent here, sent when they leave: part of the venue's pull (signals.ts).
  useEffect(() => {
    const opened = Date.now();
    return () => track("venue_viewed", id, { value: Math.min(Date.now() - opened, 3_600_000) });
  }, [id]);

  /* ── its prices: with the place itself, or a moment after it, and never changing what is already on the screen ── */
  const arriving = useFacts();
  const [facts, setFacts] = useState<Facts | "none" | null>(arriving);
  useEffect(() => {
    if (facts) return;
    if (arriving) return setFacts(arriving);
    const t = setTimeout(() => setFacts("none"), WAIT_FOR_PRICES);
    return () => clearTimeout(t);
  }, [arriving, facts]);
  const known = facts === "none" ? null : facts;
  const price = known?.prices[id] ?? null;

  /*
   * Menus are free for everybody, for good (freeMenus.ts). Were they ever not,
   * Pro and the week's featured places open the page, and everybody else has
   * the top of it and what Pro is.
   */
  const [paid, setPaid] = useState<boolean | null>(menusFree() ? true : null);
  const checkPaid = useCallback(async () => {
    if (menusFree()) return;
    const [featured, allowance] = await Promise.all([isFeaturedToday(id).catch(() => false), fetchAllowance().catch(() => null)]);
    setPaid(featured || allowance?.tier === "pro");
  }, [id]);
  useEffect(() => void checkPaid(), [checkPaid, session?.user.id]);

  /* ── the menu, and what this account recommends on it ── */
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [menuFailed, setMenuFailed] = useState(false);
  const [item, setItem] = useState<MenuItem | null>(null);
  // Item -> whether this account's recommendation counts publicly.
  const [mine, setMine] = useState<Map<string, boolean>>(new Map());
  useEffect(() => {
    if (!paid) return;
    let on = true;
    setMenuFailed(false);
    fetchMenu(id).then(
      (m) => {
        if (!on) return;
        setMenu(m);
        void fetchMyRecommendations(m.map((x) => x.id)).then((s) => on && setMine(s));
      },
      () => on && setMenuFailed(true)
    );
    return () => {
      on = false;
    };
  }, [paid, id, attempt]);
  const kinds = useMenuState(menu, venue?.type);

  /*
   * Shown straight away and put back if the database says no: waiting on a
   * round trip before a thumb lights up reads as the tap not having landed.
   */
  async function recommend(target: MenuItem, on: boolean) {
    const wasCounted = mine.get(target.id) ?? false;
    const apply = (mark: boolean | null, countDelta: number) => {
      const fix = (m: MenuItem) => (m.id === target.id ? { ...m, recommend_count: Math.max(0, (m.recommend_count ?? 0) + countDelta) } : m);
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

  /* ── star it, share it ── */
  // Starred by this account (0103), and the Pro sheet when a free account is at its ten.
  const [starred, setStarred] = useState(false);
  const [proSheet, setProSheet] = useState(false);
  useEffect(() => {
    let on = true;
    void myStarIds().then((ids) => on && setStarred(ids.has(id)));
    return () => {
      on = false;
    };
  }, [id, session?.user.id]);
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
  const groups = useSendOrShare();
  // A link that shows the name and a picture to anybody, and the place itself only in the app (/v/<id>).
  const share = () => venue && groups.offer({ kind: "venue", id, name: venue.name }, () => void shareLink(`${venue.name} on Duro!`, `${SITE_URL}/v/${id}`));

  /* ── the top of the page ── */
  const gallery = whole?.gallery_urls;
  const cover = venue?.image_url ?? null;
  const photos = useMemo(() => [...new Set([cover, ...(gallery ?? [])].filter((u): u is string => Boolean(u)))], [cover, gallery]);
  const photo = photos.length > 0;
  const face = venue ? { name: venue.name, area: venue.area, city: venue.city } : null;
  const fitted = useMemo(
    () => (face ? fitName(withoutBranch(face.name, face.area, face.city), look.id, width - EDGE * 2, Math.round(width * (photo ? 0.153 : 0.173))) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [face?.name, face?.area, face?.city, look.id, width, photo]
  );
  const shape = useMemo(() => (fitted ? topShape(fitted, photo, look.id, { width, height }) : null), [fitted, photo, look.id, width, height]);

  // Ghana keeps GMT all year, so it is this time there wherever the phone is.
  const now = new Date();
  const weekday = now.getUTCDay();
  const cinema = CINEMA.test(venue?.name ?? "");
  const said = doorShort(whole?.opening_periods, weekday, now.getUTCHours() * 60 + now.getUTCMinutes());
  // A cinema is open for its films, and those are on the page. One is kept as always open, so that a plan can have its late one.
  const door = cinema && said?.says === ALWAYS ? null : said;
  const topFacts = useMemo<TopFacts | null>(
    () =>
      whole && facts
        ? {
            door: door ? { open: door.open, says: door.says } : null,
            price: price ? priceLine(price).replace(" a head", "") : null,
            priceAloud: price ? priceLine(price) : null,
            rating: whole.place_rating || null,
            ratings: whole.place_rating_count,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [whole, facts, price, door?.open, door?.says]
  );

  const words = useMemo(() => {
    if (photo || !whole || !facts || (paid && !menu && !menuFailed)) return null;
    const dishes = menuWords(kinds.kinds);
    return dishes.length >= 6 ? dishes : [...dishes, ...saidOf(whole, known)];
  }, [photo, whole, facts, known, paid, menu, menuFailed, kinds.kinds]);

  /* ── what can be done about it ── */
  const { main, others } = useMemo((): { main: TopAction | null; others: TopAction[] } => {
    if (!whole) return { main: null, others: [] };
    const open = (url: string) => void Linking.openURL(url);
    const maps = whole.google_maps_url ?? `https://maps.apple.com/?q=${encodeURIComponent(`${whole.name} ${whole.area ?? ""} ${whole.city ?? "Accra"}`)}`;
    const dial = whole.phone?.replace(/[^\d+]/g, "") || null;
    const whatsapp = waNumber(whole.whatsapp_phone);
    const instagram = instagramUrl(whole.instagram_handle);

    const go: TopAction = { key: "go", icon: "location", label: "Directions", onPress: () => (track("directions_tapped", id), open(maps)) };
    const ways: TopAction[] = [];
    if (paid && whole.booking_url) ways.push({ key: "book", icon: "calendar", label: "Book", onPress: () => (track("book_tapped", id), open(whole.booking_url!)) });
    if (paid && dial) ways.push({ key: "call", icon: "phone", label: "Call", onPress: () => open(`tel:${dial}`) });
    if (paid && whatsapp) ways.push({ key: "whatsapp", icon: "message", label: "WhatsApp", onPress: () => open(`https://wa.me/${whatsapp}`) });
    // The best of them has a button of its own. The rest are behind the dots.
    const first = ways.shift();
    const rest: TopAction[] = [...ways, { key: "uber", icon: "car.fill", label: "Uber", onPress: () => open(uberRideLink(whole)) }];
    if (paid && instagram) rest.push({ key: "instagram", icon: "camera.fill", label: "Instagram", onPress: () => (track("instagram_opened", id), open(instagram)) });
    const more: TopAction =
      rest.length === 1
        ? rest[0]
        : {
            key: "more",
            icon: "ellipsis",
            label: "More",
            onPress: () => chooseAction({ title: whole.name, from: "touch", actions: rest.map((a) => ({ text: a.label, icon: a.icon, onPress: a.onPress })) }),
          };

    // A price we hold and enough round it: a plan can be built with it in. An estimate is not something to plan on.
    const plans = Boolean(price && !("from" in price) && !known?.alone.includes(id));
    const plan: TopAction = {
      key: "plan",
      icon: "sparkles",
      label: "Plan around it",
      onPress: () => {
        keepRoundPlace({ id, name: whole.name, type: whole.type, areaId: whole.area_id, area: whole.area, city: whole.city, photo: whole.image_url, lat: whole.lat, lng: whole.lng, hours: whole.opening_periods });
        void startNewPlan(undefined, "venue", { venueId: id });
      },
    };
    return plans ? { main: plan, others: [first, go, more].filter((a): a is TopAction => Boolean(a)) } : { main: go, others: [first, more].filter((a): a is TopAction => Boolean(a)) };
  }, [whole, paid, price, known, id]);

  /* ── scrolling ── */
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => void (y.value = e.contentOffset.y) });
  const under = top + BAR;
  const past = usePast(y, shape ? barAt(shape, top) - 14 : 1e6);
  const [searching, setSearching] = useState(false);
  const onSearching = useCallback(
    (on: boolean, at: number) => {
      setSearching(on);
      // Up under the header, so what it finds is above the keyboard.
      if (on) requestAnimationFrame(() => scroller.current?.scrollTo({ y: Math.max(0, at - under), animated: true }));
    },
    [scroller, under]
  );
  const toKind = useCallback((at: number) => scroller.current?.scrollTo({ y: at - under, animated: false }), [scroller, under]);

  // Opening a kind, a dish or the search is opening the menu, as the button on a plan's card is. Told once a visit.
  const usedMenu = kinds.used || searching || item !== null;
  const toldMenu = useRef(false);
  useEffect(() => {
    if (!usedMenu || toldMenu.current) return;
    toldMenu.current = true;
    track("menu_opened", id);
  }, [usedMenu, id]);

  const [viewing, setViewing] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  // The phone's own clock: light on a photo and dark on gold, until the header is behind it.
  const ink = topInk(look.id, photo);
  const clock = venue && !past ? (ink === "#12100C" ? "dark" : "light") : look.scheme === "dark" ? "light" : "dark";
  const bar = focused ? <StatusBar style={clock} animated /> : null;

  if (state === "gone" || !venue || !fitted || !shape) {
    return (
      <>
        {bar}
        {state === "gone" ? <VenueMissing /> : state === "failed" ? <VenueMissing onRetry={again} /> : <VenueComing />}
      </>
    );
  }

  const sells = venue.type === "activity" || venue.type === "outdoor" || venue.type === "wellness";
  // A castle whose door we know the price of has no menu to be working on, and nor does a hotel.
  const empty = venue.type === "stay" || venue.type === "outdoor" || cinema || (price && ("free" in price || "entry" in price)) ? null : sells ? "We don't have their prices yet." : "We're working on getting their menu.";

  return (
    <View style={{ flex: 1, backgroundColor: look.colors.background }}>
      {bar}
      <VenueBar past={past} shape={shape} top={top} width={width} y={y} x={x} name={venue.name} photo={cover ?? photos[0] ?? null} photos={photos.length} ink={ink} starred={starred} onStar={toggleStar} onShare={share} />
      <HeldKind state={kinds} y={y} under={under} hidden={searching} onClose={toKind} />

      <Animated.ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        indicatorStyle={look.scheme === "dark" ? "white" : "black"}
        contentContainerStyle={{ paddingBottom: insets.bottom + 116 }}
      >
        <VenueTop
          look={look}
          name={venue.name}
          what={whatAndWhere(venue)}
          fitted={fitted}
          shape={shape}
          width={width}
          top={top}
          photos={photos}
          credit={credit}
          words={words}
          facts={topFacts}
          main={main}
          others={others}
          y={y}
          x={x}
          onPhoto={setViewing}
        />

        {/* A cinema's page says what is on there (owner, 26 Dec 2026). */}
        {cinema ? <ShowingHere venueId={id} /> : null}

        {!whole && state === "failed" ? (
          <Body size={16} tone="secondary" style={{ paddingHorizontal: EDGE, paddingTop: 24 }}>
            The rest of this page didn't load.{" "}
            <Body size={16} weight="700" color={look.colors.accent} onPress={again}>
              Try again
            </Body>
          </Body>
        ) : paid === false ? (
          <View style={{ paddingHorizontal: EDGE, paddingTop: 24 }}>
            {/* The paywall lists what is behind it, because "Unlock" alone asks somebody to pay for a surprise. */}
            <Paywall tier="free" reason="venue" onPurchased={() => void checkPaid()} />
          </View>
        ) : (
          <>
            <VenueMenu
              state={kinds}
              // It is sorted by what kind of place this is, which the card it was tapped on may not have said.
              menu={venue.type ? menu : null}
              failed={menuFailed}
              onRetry={again}
              title={sells ? "Prices" : "Menu"}
              empty={empty}
              service={whole?.service_charge_pct ?? null}
              tax={whole?.tax_added_pct ?? null}
              onItem={setItem}
              searching={searching}
              onSearching={onSearching}
              tall={height - under}
            />
            {whole ? (
              <>
                <GoodToKnow venue={whole} weekday={weekday} hoursSaid={cinema && !door} doorSaid={Boolean(price && ("entry" in price || "free" in price))} reachable={Boolean(whole.phone || whole.whatsapp_phone || whole.booking_url)} callable={Boolean(whole.phone)} />
                <VenueReviews venueId={id} venueName={whole.name} signedIn={Boolean(session && !session.user.is_anonymous)} />
              </>
            ) : null}
          </>
        )}
      </Animated.ScrollView>

      {topFacts ? <VenueFoot shape={shape} top={top} bottom={insets.bottom} y={y} main={main} others={others} hidden={searching} /> : null}

      <PhotoViewer images={photos} start={viewing ?? 0} open={viewing !== null} onClose={() => setViewing(null)} alt={venue.name} />
      <ItemSheet
        item={item}
        venueName={venue.name}
        onClose={() => setItem(null)}
        recommended={item ? mine.has(item.id) : false}
        favouriteOnly={item ? mine.get(item.id) === false : false}
        onRecommend={item ? (on) => void recommend(item, on) : undefined}
      />
      <ProSheet visible={proSheet} onClose={() => setProSheet(false)} tier="free" onPurchased={() => (setProSheet(false), void checkPaid())} />
      {groups.sheet}
    </View>
  );
}
