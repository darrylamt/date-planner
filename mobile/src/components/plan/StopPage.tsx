import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text as RNText, View, type StyleProp, type TextStyle } from "react-native";
import Animated, { Easing, Extrapolation, ReduceMotion, cancelAnimation, interpolate, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import { Image, useImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Symbol } from "../Symbol";
import { PressScale, Rise } from "../motion";
import { TicketMark, ticketBrand } from "../GaderinMark";
import { FlipCard, ReserveBack, type ReserveChannel } from "../redesign/FlipCard";
import { MorphButton, MoreRow, type MoreItem } from "../redesign/MoreActions";
import { stopColours } from "../redesign/stopColours";
import { BAR } from "../venue/VenueBar";
import { BUTTON, DARK, DUSK, EDGE, FIELD, FieldWords, MainButton, RoundAction, SHADOW, lineOf, type TopAction } from "../venue/VenueTop";
import { GettingThereSheet } from "./GettingThereSheet";
import { MenuSheet } from "./MenuSheet";
import { PhotoViewer } from "./PhotoViewer";
import { ReportSheet } from "./ReportSheet";
import { StopOrder } from "./StopOrder";
import { PEEK } from "./useSwipeHint";
import { fetchPhotoCredit } from "../../lib/data";
import { useFullPicture } from "../../lib/fullPicture";
import type { Look } from "../../lib/looks";
import { TIGHT, fitName } from "../../lib/nameFit";
import { track } from "../../lib/signals";
import { clockSays, factsOf } from "../../lib/stopFacts";
import type { ItineraryOrder, ItineraryStop } from "../../lib/types";

/*
 * One stop of a plan, the whole screen of it (owner, 1 Jan 2027, who did not
 * like photos shown small between blurred sides, and chose this of three
 * pictures). Its photo is the page, with when, where and what it costs written
 * over the foot of it and the things to do about it under that. What is being
 * ordered is under the photo, and the price opens it.
 */

/* What is over the foot of the photo, from the bottom up: everything but the name has a height of its own, so where the name begins is known before anything is drawn. */
const FOOT = 12;
const OVER_BUTTONS = 13;
const PRICE = 40;
const OVER_PRICE = 11;
const OVER_NAME = 5;
const WHERE = 22;
const NOTE = 21;
const OVER_WHERE = 9;
const TIME = 32;

export interface StopActs {
  swap: (i: number) => void;
  orders: (i: number, orders: ItineraryOrder[]) => void;
  reserve: (i: number) => void;
  turnBack: () => void;
  say: (words: string) => void;
  go: (i: number) => void;
}

export interface TurnedOver {
  when: string;
  who: string;
  channels: ReserveChannel[];
  mapListing: (() => void) | null;
}

export const StopPage = memo(function StopPage({
  look,
  stop,
  previous,
  i,
  width,
  tall,
  top,
  at,
  peek,
  solids,
  current,
  near,
  mins,
  last,
  reserving,
  turned,
  hintSwap,
  rewind,
  acts,
  planKey,
  occasion,
  onReady,
}: {
  look: Look;
  stop: ItineraryStop;
  /** Where they will be setting off from. */
  previous: ItineraryStop | null;
  i: number;
  width: number;
  /** How much of the screen a stop has: all of it above the road. */
  tall: number;
  /** Where the phone's own clock ends. */
  top: number;
  at: SharedValue<number>;
  peek: SharedValue<number>;
  /** How far in the header is for each stop. */
  solids: SharedValue<number[]>;
  current: boolean;
  /** It is on the screen, or a swipe away. */
  near: boolean;
  /** To the stop after it. */
  mins: number | null;
  last: boolean;
  reserving: boolean;
  /** Reserve was tapped: who, when and how are on the back of it (owner, 3 Nov 2026). */
  turned: TurnedOver | null;
  /** Show that it can be changed for another place, until they have done it once. */
  hintSwap: boolean;
  /** Goes up each time it is asked back to its top. */
  rewind: number;
  acts: StopActs;
  planKey?: string;
  occasion?: string;
  /** Its picture has come, or there is none to wait for. */
  onReady: (i: number) => void;
}) {
  const facts = useMemo(() => factsOf(stop), [stop]);
  const c = look.colors;
  const photo = facts.images.length > 0 && !facts.poster;
  const field = FIELD[look.id];
  const ink = photo ? "#FFFFFF" : field.ink;
  const inkDark = ink !== "#FFFFFF" && field.ink === "#12100C";
  const glass = inkDark ? "rgba(18, 16, 12, 0.13)" : "rgba(255, 255, 255, 0.17)";
  const edge = photo ? "rgba(255, 255, 255, 0.26)" : undefined;
  const narrow = width < 385;
  const round = narrow ? 50 : BUTTON;

  const fitted = useMemo(() => fitName(facts.title, look.id, width - EDGE * 2, Math.round(Math.min(width * 0.132, tall * 0.078))), [facts.title, look.id, width, tall]);
  const buttons = tall - FOOT - BUTTON;
  const priceTop = buttons - OVER_BUTTONS - PRICE;
  const nameFoot = priceTop - OVER_PRICE;
  const words = nameFoot - fitted.lines * lineOf(fitted.size) - OVER_NAME - (facts.note ? NOTE : 0) - WHERE - OVER_WHERE - TIME;
  const under = top + BAR;

  const [trip, setTrip] = useState(false);
  const [report, setReport] = useState(false);
  const [menu, setMenu] = useState<"all" | "activity" | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!current) setMore(false);
  }, [current]);

  // Kept once it has been near: going back to a stop should not draw it again.
  const made = useRef(false);
  if (near) made.current = true;
  const full = made.current;

  /* ── scrolling ── */
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  const gone = Math.max(40, nameFoot - under);
  const scrolled = useAnimatedScrollHandler(
    {
      onScroll: (e) => {
        y.value = e.contentOffset.y;
        const now = interpolate(e.contentOffset.y, [gone - 30, gone], [0, 1], Extrapolation.CLAMP);
        if (solids.value[i] !== now)
          solids.modify((all) => {
            "worklet";
            all[i] = now;
            return all;
          });
      },
    },
    [gone, i]
  );
  const toOrder = Math.max(0, priceTop - under - 6);
  const told = useRef(false);
  const openOrder = () => {
    void Haptics.selectionAsync();
    if (!told.current) track("details_opened", stop.venue_id);
    told.current = true;
    scroll.current?.scrollTo({ y: y.value > toOrder / 2 ? 0 : toOrder, animated: true });
  };
  // Another place has taken this one's: it starts at the top of its page.
  const was = useRef(stop.venue_id);
  useEffect(() => {
    if (was.current === stop.venue_id) return;
    was.current = stop.venue_id;
    told.current = false;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [stop.venue_id, scroll]);

  useEffect(() => {
    if (rewind) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [rewind, scroll]);

  /* ── what can be done about it ── */
  const onward = last ? "The whole plan" : "Next stop";
  const reserve: TopAction = { key: "reserve", icon: "phone.fill", label: "Reserve a table", onPress: () => (track("book_tapped", stop.venue_id), acts.reserve(i)) };
  const ride: TopAction = { key: "go", icon: "car.fill", label: "Get there", onPress: () => (track("directions_tapped", stop.venue_id), setTrip(true)) };
  const tickets: TopAction | null = facts.tickets ? { key: "tickets", icon: "ticket", label: facts.ticketLabel, onPress: () => (track("book_tapped", stop.venue_id), void Linking.openURL(facts.tickets!)) } : null;
  const brand = ticketBrand(facts.tickets);
  const moreItems: MoreItem[] = [
    { key: "maps", label: "Maps", icon: "mappin.and.ellipse", onPress: () => (track("maps_opened", stop.venue_id), void Linking.openURL(facts.maps)) },
    ...(facts.instagram ? [{ key: "ig", label: "Instagram", icon: "instagram" as const, onPress: () => (track("instagram_opened", stop.venue_id), void Linking.openURL(facts.instagram!)) }] : []),
    ...(facts.organiser ? [{ key: "call", label: "Call", icon: "phone.fill" as const, onPress: () => void Linking.openURL(`tel:${facts.organiser}`) }] : []),
    { key: "report", label: "Report", icon: "flag", onPress: () => setReport(true) },
  ];
  // White on a photo in every look: the main button at the foot of the screen is the coloured one.
  const fill = inkDark ? field.button : "#FFFFFF";
  const onFill = inkDark ? field.onButton : "#0B0B0F";

  const colours = stopColours(look)[i % 3];
  // Gold on gold, or red on red: a number in the field's own colour would not be seen on it.
  const lost = !photo && colours.bg === field.from;
  // And Daylight's black on the dark of a photo.
  const dim = photo && look.id === "daylight" && colours.bg === look.primary;
  const badge = lost ? { bg: field.button, fg: field.onButton } : dim ? { bg: "#FFFFFF", fg: "#0B0B0F" } : colours;

  const body = (size: number, weight: "600" | "700", lineHeight: number, extra?: TextStyle): StyleProp<TextStyle> => [
    { fontFamily: weight === "700" ? "Figtree_700Bold" : "Figtree_600SemiBold", fontSize: size, lineHeight, color: ink },
    photo ? SHADOW : null,
    extra,
  ];
  const room = Math.round(fitted.size * 0.16);

  const arrow = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(peek.value, [0, PEEK], [0, 7], Extrapolation.CLAMP) }] }));

  const front = (
    <Animated.ScrollView
      ref={scroll}
      onScroll={scrolled}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="never"
      scrollsToTop={current}
      nestedScrollEnabled
      directionalLockEnabled
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ minHeight: toOrder + tall }}
    >
      <View style={{ height: tall }}>
        {photo ? (
          <StopPhoto key={facts.images[0]} url={facts.images[0]} venueId={stop.venue_id} ours={!stop.event?.image_url} title={facts.title} look={look} i={i} at={at} y={y} width={width} tall={tall} words={words} top={top} load={full} onReady={onReady} onPress={() => setViewing(0)} />
        ) : (
          <StopField look={look} y={y} tall={tall}>
            {facts.poster ? (
              <StopPoster key={facts.images[0]} url={facts.images[0]} title={facts.title} load={full} width={width} from={under + 6} to={words - 18} i={i} onReady={onReady} onPress={() => setViewing(0)} />
            ) : (
              <FieldWords words={facts.words} shape={{ height: tall, words }} top={top} look={look} />
            )}
          </StopField>
        )}
        {!photo && !facts.poster ? <Ready i={i} onReady={onReady} /> : null}

        {/* Its height is the sum of what is in it, so all of it sits on the foot. */}
        <View pointerEvents="box-none" style={{ position: "absolute", left: EDGE, right: EDGE, bottom: FOOT, height: tall - FOOT - words }}>
          <Rise trigger={stop.venue_id} distance={7} style={{ flex: 1 }}>
            <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", height: TIME, marginBottom: OVER_WHERE }}>
              <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: badge.bg, alignItems: "center", justifyContent: "center" }}>
                  <RNText allowFontScaling={false} style={{ fontFamily: "Figtree_700Bold", fontSize: 15, color: badge.fg }}>
                    {String(i + 1)}
                  </RNText>
                </View>
                <RNText allowFontScaling={false} numberOfLines={1} style={[{ fontFamily: look.display["800"], fontSize: 27, lineHeight: TIME, letterSpacing: -0.9, color: ink }, photo ? SHADOW : null]}>
                  {clockSays(stop.arrival_time)}
                </RNText>
              </View>
              {stop.reservation_requested ? <Chip icon="checkmark" words="Requested" ink={ink} glass={glass} /> : null}
              {facts.images.length > 1 ? <Chip icon="photo.on.rectangle" words={String(facts.images.length)} aloud={`${facts.images.length} photos`} ink={ink} glass={glass} onPress={() => setViewing(0)} /> : null}
            </View>
            <View pointerEvents="none">
              <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={body(16, "600", WHERE)}>
                {facts.where}
              </RNText>
            </View>
            {facts.note ? (
              <Pressable disabled={!facts.film} accessibilityRole={facts.film ? "link" : "text"} accessibilityHint={facts.film ? "Opens the film" : undefined} onPress={() => router.push(`/film/${facts.film}`)} hitSlop={6} style={{ height: NOTE, flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" }}>
                <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={body(16, "700", NOTE, { flexShrink: 1 })}>
                  {facts.note}
                </RNText>
                {facts.film ? <Symbol name="chevron.right" size={12} weight="bold" color={ink} /> : null}
              </Pressable>
            ) : null}
            <View pointerEvents="none">
              <RNText
                accessibilityRole="header"
                accessibilityLabel={facts.title}
                allowFontScaling={false}
                style={[
                  {
                    fontFamily: look.display["800"],
                    fontSize: fitted.size,
                    lineHeight: lineOf(fitted.size),
                    letterSpacing: -fitted.size * TIGHT,
                    color: ink,
                    // An iPhone sets lines this close higher than the room it gives them, and Android cuts what sticks out.
                    paddingVertical: room,
                    marginTop: OVER_NAME - room,
                    marginBottom: -room,
                    marginRight: -8,
                  },
                  photo ? SHADOW : null,
                ]}
              >
                {fitted.text}
              </RNText>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: PRICE, marginTop: OVER_PRICE, marginBottom: OVER_BUTTONS }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${facts.price}. Shows what is being ordered.`} onPress={openOrder} hitSlop={{ top: 8, bottom: 6, right: 10 }} style={({ pressed }) => ({ height: PRICE, flexDirection: "row", alignItems: "center", gap: 7, opacity: pressed ? 0.6 : 1, flexShrink: 1 })}>
                <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={body(18, "700", 24, { fontVariant: ["tabular-nums"], flexShrink: 1 })}>
                  {facts.price}
                </RNText>
                <Turns y={y} over={toOrder}>
                  <Symbol name="chevron.down" size={14} weight="bold" color={ink} />
                </Turns>
              </Pressable>
              <PressScale
                to={0.95}
                accessibilityRole="button"
                accessibilityLabel={mins ? `${onward}, ${mins} minutes away` : onward}
                onPress={() => acts.go(i + 1)}
                hitSlop={{ top: 5, bottom: 5, left: 6, right: 6 }}
                style={{ height: PRICE, borderRadius: PRICE / 2, paddingLeft: 15, paddingRight: 13, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: glass, borderWidth: edge ? StyleSheet.hairlineWidth * 2 : 0, borderColor: edge }}
              >
                <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_700Bold", fontSize: 15, color: ink }}>
                  {onward}
                </RNText>
                {mins ? (
                  <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_600SemiBold", fontSize: 15, color: ink, opacity: 0.8 }}>
                    {`${mins} min`}
                  </RNText>
                ) : null}
                <Animated.View style={arrow}>
                  <Symbol name="chevron.right" size={13} weight="bold" color={ink} />
                </Animated.View>
              </PressScale>
            </View>
            {more ? (
              <View style={{ height: BUTTON, justifyContent: "flex-end" }}>
                <MoreRow items={moreItems} onClose={() => setMore(false)} fill={glass} edge={edge} ink={ink} onInk={inkDark ? field.from : "#0B0B0F"} />
              </View>
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: narrow ? 8 : 9, height: BUTTON }}>
                <MainButton action={tickets ?? ride} glyph={tickets && brand ? <TicketMark brand={brand} size={21} /> : undefined} fill={fill} ink={onFill} tight={narrow} />
                {tickets ? <RoundAction action={ride} size={round} fill={glass} edge={edge} ink={ink} /> : facts.canReserve ? <RoundAction action={reserve} busy={reserving} size={round} fill={glass} edge={edge} ink={ink} /> : null}
                <Swap size={round} fill={glass} edge={edge} ink={ink} hint={hintSwap && current} onPress={() => acts.swap(i)} />
                <MorphButton items={moreItems} onPress={() => setMore(true)} size={round} fill={glass} edge={edge} ink={ink} />
              </View>
            )}
          </Rise>
        </View>
      </View>
      {full ? <StopOrder key={stop.venue_id} stop={stop} facts={facts} planKey={planKey} occasion={occasion} onOrders={(orders) => acts.orders(i, orders)} onMenu={(which) => (track("menu_opened", stop.venue_id), setMenu(which))} /> : null}
    </Animated.ScrollView>
  );

  return (
    <View accessibilityElementsHidden={!current} importantForAccessibility={current ? "auto" : "no-hide-descendants"} style={{ width, height: tall, overflow: "hidden", backgroundColor: c.background }}>
      <FlipCard
        flipped={turned !== null}
        front={front}
        back={
          turned ? (
            <View style={{ flex: 1, paddingTop: under + 4, paddingHorizontal: 14, paddingBottom: 6 }}>
              <ReserveBack venue={stop.name} when={turned.when} who={turned.who} channels={turned.channels} mapListing={turned.mapListing} onClose={acts.turnBack} />
            </View>
          ) : null
        }
      />
      {full ? (
        <>
          <GettingThereSheet visible={trip} onClose={() => setTrip(false)} stop={stop} previous={previous} />
          <ReportSheet visible={report} onClose={() => setReport(false)} venueId={stop.venue_id} venueName={stop.name} onDone={acts.say} />
          <MenuSheet visible={menu === "all"} onClose={() => setMenu(null)} venueId={stop.venue_id} venueName={stop.name} orders={stop.orders} onOrdersChange={(orders) => acts.orders(i, orders)} planKey={planKey} occasion={occasion} />
          {facts.activity ? <MenuSheet visible={menu === "activity"} onClose={() => setMenu(null)} venueId={stop.venue_id} venueName={stop.name} orders={stop.orders} onOrdersChange={(orders) => acts.orders(i, orders)} only="activity" /> : null}
          {facts.images.length ? <PhotoViewer images={facts.images} start={viewing ?? 0} open={viewing !== null} onClose={() => setViewing(null)} alt={facts.title} /> : null}
        </>
      ) : null}
    </View>
  );
});

/* ── what it is written on ────────────────────────────────────────────── */

const between = (least: number, n: number, most: number) => Math.max(least, Math.min(most, n));
/** How far the photo lags behind the page as it goes by. */
const DRIFT = 68;

// Who took each place's photo, asked for once.
const credits = new Map<string, string | null>();

function StopPhoto({ url, venueId, ours, title, look, i, at, y, width, tall, words, top, load, onReady, onPress }: { url: string; venueId: string; /** It is the place's own, and not an event's. */ ours: boolean; title: string; look: Look; i: number; at: SharedValue<number>; y: SharedValue<number>; width: number; tall: number; words: number; top: number; load: boolean; onReady: (i: number) => void; onPress: () => void }) {
  const { uri, failed } = useFullPicture(url, load);
  const [credit, setCredit] = useState<string | null>(credits.get(venueId) ?? null);
  useEffect(() => {
    if (!load || !ours || credits.has(venueId)) return;
    let on = true;
    void fetchPhotoCredit(venueId).then((said) => {
      credits.set(venueId, said);
      if (on) setCredit(said);
    });
    return () => {
      on = false;
    };
  }, [load, ours, venueId]);

  // Not down to the road: most photos are wide, and the taller it is the less of one is seen.
  const high = Math.min(tall, words + 150);
  const light = look.id === "daylight";
  const dark = DARK[look.id];
  const shade = useMemo(() => {
    const over = words / high;
    return {
      colors: [`rgba(${dark}, 0.56)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0.5)`, `rgba(${dark}, 0.82)`, light ? `rgb(${dark})` : look.colors.background] as const,
      stops: [0, 0.24, between(0.3, over - 0.22, 0.56), between(0.42, over + 0.02, 0.76), between(0.6, over + 0.15, 0.9), 1] as const,
    };
  }, [words, high, dark, light, look]);

  const drifts = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value - i, [-1, 1], [-DRIFT, DRIFT], Extrapolation.CLAMP) }] }), [i]);
  // Pulled down, it grows to fill the gap.
  const grows = useAnimatedStyle(() => (y.value < 0 ? { transform: [{ translateY: y.value / 2 }, { scale: 1 - y.value / high }] } : { transform: [{ translateY: 0 }, { scale: 1 }] }), [high]);

  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: tall, backgroundColor: light ? `rgb(${dark})` : look.colors.background }}>
      <Animated.View style={[{ height: high, overflow: "hidden" }, grows]}>
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${title}, photo. Opens it full screen.`} onPress={onPress} style={StyleSheet.absoluteFill}>
          <LinearGradient colors={DUSK[look.id]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
          <Animated.View style={[{ position: "absolute", left: -DRIFT, top: 0, width: width + DRIFT * 2, height: high }, drifts]}>
            {uri ? (
              <Image
                source={{ uri }}
                style={{ flex: 1 }}
                contentFit="cover"
                contentPosition={{ left: "50%", top: "30%" }}
                transition={180}
                recyclingKey={url}
                onLoad={() => onReady(i)}
                onError={() => {
                  failed();
                  onReady(i);
                }}
              />
            ) : null}
          </Animated.View>
        </Pressable>
        <LinearGradient pointerEvents="none" colors={shade.colors} locations={shade.stops} style={StyleSheet.absoluteFill} />
        {credit ? (
          // A licence asks for the photographer's name on the photo (0105).
          <RNText pointerEvents="none" numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ position: "absolute", left: EDGE, right: 110, top: top + BAR + 2, fontFamily: "Figtree_500Medium", fontSize: 10, lineHeight: 13, color: "rgba(255, 255, 255, 0.86)", textShadowColor: "rgba(0, 0, 0, 0.6)", textShadowRadius: 3 }}>
            {credit}
          </RNText>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** The look's own colour, for a stop with no photo of its own. */
function StopField({ look, y, tall, children }: { look: Look; y: SharedValue<number>; tall: number; children: ReactNode }) {
  const field = FIELD[look.id];
  const grows = useAnimatedStyle(() => (y.value < 0 ? { transform: [{ translateY: y.value / 2 }, { scale: 1 - y.value / tall }] } : { transform: [{ translateY: 0 }, { scale: 1 }] }), [tall]);
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: tall }}>
      <Animated.View style={[StyleSheet.absoluteFill, grows]}>
        {look.id === "night" ? (
          <LinearGradient colors={[field.from, field.mid, field.to, look.colors.background]} locations={[0, 0.52, 0.82, 1]} start={{ x: 0.42, y: 0 }} end={{ x: 0.58, y: 1 }} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: field.from }]} />
        )}
      </Animated.View>
      {children}
    </View>
  );
}

/** An event's poster, the whole of it: its date, line-up and price are printed to its edges. */
function StopPoster({ url, title, load, width, from, to, i, onReady, onPress }: { url: string; title: string; load: boolean; width: number; from: number; to: number; i: number; onReady: (i: number) => void; onPress: () => void }) {
  const { uri, failed } = useFullPicture(url, load, 1080);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: EDGE, right: EDGE, top: from, height: Math.max(60, to - from), alignItems: "center", justifyContent: "center" }}>
      {uri ? <Poster key={uri} uri={uri} title={title} wide={width - EDGE * 2} high={Math.max(60, to - from)} onReady={() => onReady(i)} onFailed={failed} onPress={onPress} /> : null}
    </View>
  );
}

function Poster({ uri, title, wide, high, onReady, onFailed, onPress }: { uri: string; title: string; wide: number; high: number; onReady: () => void; onFailed: () => void; onPress: () => void }) {
  // Its own shape is only known once it has come, and its corners and its shadow need it.
  const picture = useImage(uri, {
    onError: () => {
      onFailed();
      onReady();
    },
  });
  const ready = useRef(onReady);
  ready.current = onReady;
  useEffect(() => {
    if (picture) ready.current();
  }, [picture]);
  if (!picture) return null;
  const scale = Math.min(wide / picture.width, high / picture.height);
  const shape = { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale), borderRadius: 18 };
  return (
    <Rise distance={8}>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${title}, poster. Opens it full screen.`} onPress={onPress} style={[shape, { backgroundColor: "#1A1714", shadowColor: "#000000", shadowOpacity: 0.36, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 12 }]}>
        <Image source={picture} style={shape} contentFit="cover" />
      </Pressable>
    </Rise>
  );
}

/** Nothing to wait for. */
function Ready({ i, onReady }: { i: number; onReady: (i: number) => void }) {
  useEffect(() => onReady(i), [i, onReady]);
  return null;
}

/* ── small things on it ───────────────────────────────────────────────── */

function Chip({ icon, words, aloud, ink, glass, onPress }: { icon: TopAction["icon"]; words: string; aloud?: string; ink: string; glass: string; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} accessibilityRole={onPress ? "button" : "text"} accessibilityLabel={aloud ?? words} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ marginLeft: 8, height: TIME, borderRadius: TIME / 2, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: glass, opacity: pressed ? 0.6 : 1 })}>
      <Symbol name={icon} size={15} weight="semibold" color={ink} />
      <RNText allowFontScaling={false} style={{ fontFamily: "Figtree_700Bold", fontSize: 14, color: ink }}>
        {words}
      </RNText>
    </Pressable>
  );
}

/** Down while what is ordered is out of sight, and up once it is on the screen. */
function Turns({ y, over, children }: { y: SharedValue<number>; over: number; children: ReactNode }) {
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${interpolate(y.value, [over * 0.3, Math.max(1, over)], [0, 180], Extrapolation.CLAMP)}deg` }] }), [over]);
  return <Animated.View style={turn}>{children}</Animated.View>;
}

const SWAP_HINT = "aduro-swap-hint-v1";
// Read once per launch, so every stop does not ask the phone the same question.
let swapSeen: boolean | null = null;

/** Another place in its stead. In somebody's first plan a ring goes out from it until they have tried it. */
function Swap({ size, fill, edge, ink, hint, onPress }: { size: number; fill: string; edge?: string; ink: string; hint: boolean; onPress: () => void }) {
  const [showing, setShowing] = useState(false);
  const ring = useSharedValue(0);
  useEffect(() => {
    if (!hint) return setShowing(false);
    let live = true;
    void (async () => {
      // With nowhere to remember it, better never than every time.
      if (swapSeen === null) swapSeen = await AsyncStorage.getItem(SWAP_HINT).then((v) => v === "1", () => true);
      if (live && !swapSeen) setShowing(true);
    })();
    return () => {
      live = false;
    };
  }, [hint]);
  useEffect(() => {
    if (!showing) return;
    ring.value = withRepeat(withSequence(withTiming(0, { duration: 0 }), withDelay(600, withTiming(1, { duration: 1000, easing: Easing.out(Easing.quad) }))), -1, false, undefined, ReduceMotion.System);
    return () => {
      cancelAnimation(ring);
      ring.value = 0;
    };
  }, [showing, ring]);
  const goes = useAnimatedStyle(() => ({ opacity: ring.value === 0 ? 0 : (1 - ring.value) * 0.55, transform: [{ scale: 1 + ring.value * 0.5 }] }));
  return (
    <View>
      {showing ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: ink }, goes]} /> : null}
      <RoundAction
        action={{
          key: "swap",
          icon: "arrow.triangle.2.circlepath",
          label: "Swap this stop for another place",
          onPress: () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            if (!swapSeen) {
              swapSeen = true;
              void AsyncStorage.setItem(SWAP_HINT, "1").catch(() => undefined);
            }
            setShowing(false);
            onPress();
          },
        }}
        size={size}
        fill={fill}
        edge={edge}
        ink={ink}
      />
    </View>
  );
}
