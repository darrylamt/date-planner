import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text as RNText, View, type StyleProp, type TextStyle } from "react-native";
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import type { SymbolViewProps } from "expo-symbols";
import { Symbol } from "../Symbol";
import { PressScale, Rise } from "../motion";
import type { Look, LookId } from "../../lib/looks";
import { TIGHT, type Fitted } from "../../lib/nameFit";
import { smallPicture } from "../../lib/smallPicture";

/*
 * The top of a place's page (owner, 1 Jan 2027, of three layouts shown to
 * them: "i prefer this"). Its photo is the page, with its name across it, what
 * decides whether to go, and what to do about it. Two places in three have no
 * photo: those open on the look's own colour with their dishes written on it.
 */

/** Either side of the words. */
export const EDGE = 20;
const BUTTON = 54;
/** What sits over and under the name, from the top: what it is, the name, what decides it, the buttons. */
const WHAT = 28;
const UNDER_NAME = 14;
const FACTS = 21;
const OVER_BUTTONS = 19;

const between = (least: number, n: number, most: number) => Math.max(least, Math.min(most, n));

export interface TopShape {
  /** How tall the whole of it is, and how much of that is photo. */
  height: number;
  photo: number;
  /** From the top down to the first word. */
  words: number;
  /** The foot of the name, and of the buttons. */
  name: number;
  buttons: number;
  /** One of the round buttons, and what is between two. */
  round: number;
  gap: number;
}

/** Where everything goes, worked out before any of it is drawn, so nothing moves once it is. */
export function topShape(fitted: Fitted, photo: boolean, look: LookId, screen: { width: number; height: number }): TopShape {
  const height = Math.round(photo ? between(520, screen.height * 0.803, 760) : between(470, screen.height * 0.657, 620));
  const foot = photo ? (look === "daylight" ? 22 : 10) : 24;
  // Beside three round buttons on a narrow phone, the words in the big one need the room.
  const narrow = screen.width < 385;
  const buttons = height - foot;
  const name = buttons - BUTTON - OVER_BUTTONS - FACTS - UNDER_NAME;
  return { height, photo: height - 72, words: name - fitted.lines * lineOf(fitted.size) - WHAT, name, buttons, round: narrow ? 50 : BUTTON, gap: narrow ? 8 : 10 };
}
/** How tall one line of a name that size is. */
export const lineOf = (size: number) => Math.round(size * 0.96);

/* ── the colours of it ────────────────────────────────────────────────── */

export const DARK: Record<LookId, string> = { kente: "8, 6, 3", night: "9, 7, 18", daylight: "8, 7, 10" };
/** Behind a photo that has not come. */
export const DUSK: Record<LookId, [string, string, string]> = {
  kente: ["#4A3515", "#241B0F", "#12100C"],
  night: ["#452B78", "#1B1336", "#0C0A16"],
  daylight: ["#4A2034", "#1B1720", "#0B0B0F"],
};
/** With no photo: the field, what is written on it, and its buttons. The top of somebody's own page is the same. */
export const FIELD: Record<LookId, { from: string; mid: string; to: string; ink: string; faint: string; round: string; button: string; onButton: string; open: string }> = {
  kente: { from: "#F2C14E", mid: "#F2C14E", to: "#F2C14E", ink: "#12100C", faint: "rgba(18, 16, 12, 0.13)", round: "rgba(18, 16, 12, 0.13)", button: "#12100C", onButton: "#F2C14E", open: "#1F7A4D" },
  night: { from: "#6D4BC9", mid: "#3A2372", to: "#1B1336", ink: "#F5F3FF", faint: "rgba(255, 255, 255, 0.1)", round: "rgba(255, 255, 255, 0.18)", button: "#FFB547", onButton: "#170F2B", open: "#4ADE80" },
  daylight: { from: "#E11D48", mid: "#E11D48", to: "#E11D48", ink: "#FFFFFF", faint: "rgba(255, 255, 255, 0.17)", round: "rgba(255, 255, 255, 0.18)", button: "#FFFFFF", onButton: "#0B0B0F", open: "#FFFFFF" },
};

/** What the words, the icons and the phone's own clock are written in up there. */
export const topInk = (look: LookId, photo: boolean) => (photo ? "#FFFFFF" : FIELD[look].ink);

/* ── the photos ───────────────────────────────────────────────────────── */

export const SHADOW: TextStyle = { textShadowColor: "rgba(0, 0, 0, 0.35)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10 };

/** Which address each photo is best had from: the one the list it was tapped in has loaded, or one the size of the screen. */
const source = new Map<string, string>();

function Photo({ url, load, label, credit, top, width, height, look, onPress, current }: { url: string; load: boolean; label: string; credit: string | null; top: number; width: number; height: number; look: LookId; onPress: () => void; current: boolean }) {
  const [uri, setUri] = useState(() => source.get(url) ?? null);
  useEffect(() => {
    if (!load || uri) return;
    let on = true;
    const use = (had: boolean) => {
      source.set(url, had ? url : smallPicture(url, 1920));
      if (on) setUri(source.get(url)!);
    };
    Image.getCachePathAsync(url).then(
      (path) => use(Boolean(path)),
      () => use(false)
    );
    return () => {
      on = false;
    };
  }, [load, uri, url]);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={label}
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
      onPress={onPress}
      style={{ width, height, overflow: "hidden" }}
    >
      <LinearGradient colors={DUSK[look]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {load && uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={180}
          recyclingKey={url}
          onError={() => {
            // The website makes the smaller ones. Without it, the photo itself.
            if (uri === url) return;
            source.set(url, url);
            setUri(url);
          }}
        />
      ) : null}
      {credit ? (
        // A licence asks for the photographer's name on the photo (0105).
        <RNText numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ position: "absolute", left: EDGE, right: 110, top: top + 54, fontFamily: "Figtree_500Medium", fontSize: 10, lineHeight: 13, color: "rgba(255, 255, 255, 0.86)", textShadowColor: "rgba(0, 0, 0, 0.6)", textShadowRadius: 3 }}>
          {credit}
        </RNText>
      ) : null}
    </Pressable>
  );
}

/** How many there are, and which this is: along the top, as in a story. */
export function PhotoBars({ count, x, width }: { count: number; x: SharedValue<number>; width: number }) {
  if (count < 2) return null;
  return (
    <View pointerEvents="none" style={{ flexDirection: "row", gap: 4, paddingHorizontal: 16 }}>
      {Array.from({ length: count }, (_, i) => (
        <PhotoBar key={i} i={i} x={x} width={width} />
      ))}
    </View>
  );
}
function PhotoBar({ i, x, width }: { i: number; x: SharedValue<number>; width: number }) {
  const lit = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(x.value / width - i), [0, 1], [0.96, 0.38], Extrapolation.CLAMP) }), [i, width]);
  return <Animated.View style={[{ flex: 1, height: 3, borderRadius: 2, backgroundColor: "#FFFFFF" }, lit]} />;
}

/* ── the words behind a name with no photo ────────────────────────────── */

const WORD_LINE = 50;
const WORD_TOP = 49;

/** Its own dishes, set large and faint across the field, and fainter where the name is written over them. */
function Words({ words, shape, top, look }: { words: string[]; shape: TopShape; top: number; look: Look }) {
  const first = top + WORD_TOP;
  const lines = Math.ceil((shape.height - first) / WORD_LINE);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {/* As wide as its longest line: they run off the side, and a line is not cut to the room its parent has. */}
      <Rise distance={0} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1600 }}>
        {Array.from({ length: lines }, (_, i) => {
          const from = (i * 3) % words.length;
          const line = [...words.slice(from), ...words, ...words].slice(0, 7).join("  ·  ");
          const under = first + (i + 1) * WORD_LINE > shape.words + 6;
          return (
            <RNText
              key={i}
              numberOfLines={1}
              ellipsizeMode="clip"
              allowFontScaling={false}
              style={{
                position: "absolute",
                top: first + i * WORD_LINE,
                left: -10 - ((i * 97) % 190),
                width: 1400,
                fontFamily: look.display["800"],
                fontSize: 41,
                lineHeight: WORD_LINE,
                letterSpacing: -1.4,
                color: FIELD[look.id].faint,
                opacity: under ? 0.3 : 1,
              }}
            >
              {line}
            </RNText>
          );
        })}
      </Rise>
    </View>
  );
}

/* ── the whole of it ──────────────────────────────────────────────────── */

export interface TopAction {
  key: string;
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
}

export interface TopFacts {
  /** "Open until 10 PM", or when it opens. Null when nobody knows. */
  door: { open: boolean; says: string } | null;
  /** "About GHS 280", and the same as it is said aloud. */
  price: string | null;
  priceAloud: string | null;
  rating: number | null;
  ratings: number | null;
}

export const VenueTop = memo(function VenueTop({
  look,
  name,
  what,
  fitted,
  shape,
  width,
  top,
  photos,
  credit,
  words,
  facts,
  main,
  others,
  y,
  x,
  onPhoto,
}: {
  look: Look;
  /** In full, as it is said aloud. */
  name: string;
  /** "Restaurant in La". */
  what: string;
  fitted: Fitted;
  shape: TopShape;
  width: number;
  /** Where the phone's own clock ends. */
  top: number;
  photos: string[];
  credit: string | null;
  /** Null until they are known. */
  words: string[] | null;
  /** Null until they are known: their room is kept, and they come together with the buttons. */
  facts: TopFacts | null;
  main: TopAction | null;
  others: TopAction[];
  /** How far the page has been scrolled, and how far along the photos are. */
  y: SharedValue<number>;
  x: SharedValue<number>;
  onPhoto: (i: number) => void;
}) {
  const photo = photos.length > 0;
  const light = look.id === "daylight";
  const field = FIELD[look.id];
  const ink = photo ? "#FFFFFF" : field.ink;
  const dark = DARK[look.id];
  const [at, setAt] = useState(0);

  const scrolled = useAnimatedScrollHandler({ onScroll: (e) => void (x.value = e.contentOffset.x) });
  const settled = useCallback((i: number) => {
    setAt(i);
    void Haptics.selectionAsync();
  }, []);
  useAnimatedReaction(
    () => Math.round(x.value / width),
    (i, was) => {
      if (was !== null && i !== was) runOnJS(settled)(i);
    },
    [width, settled]
  );

  const tall = photo ? shape.photo : shape.height;
  // Pulled down, it grows to fill the gap.
  const grows = useAnimatedStyle(
    () => (y.value < 0 ? { transform: [{ translateY: y.value / 2 }, { scale: 1 - y.value / tall }] } : { transform: [{ translateY: 0 }, { scale: 1 }] }),
    [tall]
  );

  /*
   * The dark the words are read on starts over them, however many lines the
   * name takes. In Kente and Night the photo ends in the page's own colour; in
   * Daylight it stays dark to the end and the white page starts under it.
   */
  const shade = useMemo(() => {
    const over = shape.words / shape.photo;
    const end = light ? `rgb(${dark})` : look.colors.background;
    return {
      colors: [`rgba(${dark}, 0.58)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0.46)`, `rgba(${dark}, 0.8)`, end] as const,
      stops: [0, 0.21, between(0.24, over - 0.25, 0.46), between(0.34, over - 0.05, 0.64), between(0.5, over + 0.14, 0.84), 1] as const,
    };
  }, [shape.words, shape.photo, light, dark, look]);

  const body = (size: number, weight: "500" | "600" | "700", more?: TextStyle): StyleProp<TextStyle> => [
    { fontFamily: weight === "700" ? "Figtree_700Bold" : weight === "600" ? "Figtree_600SemiBold" : "Figtree_500Medium", fontSize: size, lineHeight: Math.round(size * 1.34), color: ink },
    photo ? SHADOW : null,
    more,
  ];
  // An iPhone sets lines this close to each other higher than the room it gives them, and Android cuts what sticks out.
  const room = Math.round(fitted.size * 0.16);

  return (
    <View style={{ width, minHeight: shape.height, backgroundColor: photo ? (light ? `rgb(${dark})` : look.colors.background) : field.to }}>
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: tall }, grows]}>
        {photo ? (
          <>
            <Animated.ScrollView
              horizontal
              pagingEnabled
              nestedScrollEnabled
              directionalLockEnabled
              scrollEnabled={photos.length > 1}
              bounces={false}
              overScrollMode="never"
              scrollsToTop={false}
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={scrolled}
              style={{ flex: 1 }}
            >
              {photos.map((url, i) => (
                <Photo
                  key={`${url}-${i}`}
                  url={url}
                  load={Math.abs(i - at) <= 1}
                  current={i === at}
                  label={`${name}, photo ${i + 1} of ${photos.length}. Opens it full screen.`}
                  credit={i ? null : credit}
                  top={top}
                  width={width}
                  height={tall}
                  look={look.id}
                  onPress={() => onPhoto(i)}
                />
              ))}
            </Animated.ScrollView>
            <LinearGradient pointerEvents="none" colors={shade.colors} locations={shade.stops} style={StyleSheet.absoluteFill} />
          </>
        ) : (
          <LinearGradient colors={[field.from, field.mid, field.to]} locations={[0, 0.55, 1]} start={{ x: 0.42, y: 0 }} end={{ x: 0.58, y: 1 }} style={StyleSheet.absoluteFill} />
        )}
      </Animated.View>
      {!photo && words?.length ? <Words words={words} shape={shape} top={top} look={look} /> : null}

      {/* A swipe that starts on the words still turns the photo under them. */}
      <View pointerEvents="box-none" style={{ paddingTop: shape.words, paddingHorizontal: EDGE, paddingBottom: shape.height - shape.buttons }}>
        <View pointerEvents="none">
          <RNText numberOfLines={1} maxFontSizeMultiplier={1.15} style={body(15, "600", { lineHeight: 20, marginBottom: WHAT - 20, opacity: 0.92 })}>
            {what}
          </RNText>
          <RNText
            accessibilityRole="header"
            accessibilityLabel={name}
            allowFontScaling={false}
            style={[
              {
                fontFamily: look.display["800"],
                fontSize: fitted.size,
                lineHeight: lineOf(fitted.size),
                letterSpacing: -fitted.size * TIGHT,
                color: ink,
                paddingVertical: room,
                marginVertical: -room,
                // The last letter's own spacing is outside the line.
                marginRight: -8,
              },
              photo ? SHADOW : null,
            ]}
          >
            {fitted.text}
          </RNText>
        </View>
        <View pointerEvents="box-none" style={{ minHeight: FACTS + OVER_BUTTONS + BUTTON, marginTop: UNDER_NAME }}>
          {facts && main ? (
            <Rise distance={5}>
              <FactsLine facts={facts} ink={ink} dot={photo ? "#4ADE80" : field.open} text={body} />
              <View style={{ flexDirection: "row", gap: shape.gap, marginTop: OVER_BUTTONS, height: BUTTON, alignItems: "center" }}>
                <MainButton action={main} fill={photo ? (light ? "#FFFFFF" : look.primary) : field.button} ink={photo ? (light ? "#0B0B0F" : look.onPrimary) : field.onButton} tight={shape.round < BUTTON} />
                {others.map((a) => (
                  <RoundAction key={a.key} action={a} size={shape.round} fill={photo ? "rgba(255, 255, 255, 0.16)" : field.round} edge={photo ? "rgba(255, 255, 255, 0.26)" : undefined} ink={ink} />
                ))}
              </View>
            </Rise>
          ) : null}
        </View>
      </View>
    </View>
  );
});

/** Whether it is open, what it comes to, and how it is rated. Only what is known. */
function FactsLine({ facts, ink, dot, text }: { facts: TopFacts; ink: string; dot: string; text: (size: number, weight: "500" | "600" | "700", more?: TextStyle) => StyleProp<TextStyle> }) {
  const { door, price, priceAloud, rating, ratings } = facts;
  const aloud = [door?.says, priceAloud, rating ? `Rated ${rating.toFixed(1)}${ratings ? ` by ${ratings.toLocaleString("en-GB")} people` : ""}` : null].filter(Boolean).join(". ");
  const words = (s: string) => (
    <RNText maxFontSizeMultiplier={1.15} style={text(15, "600", { lineHeight: FACTS })}>
      {s}
    </RNText>
  );
  return (
    <View pointerEvents="none" accessible={aloud.length > 0} accessibilityLabel={aloud} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 3, minHeight: FACTS }}>
      {door ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: door.open ? dot : "transparent", borderWidth: door.open ? 0 : 1.5, borderColor: ink }} />
          {words(door.says)}
        </View>
      ) : null}
      {price ? words(price) : null}
      {rating ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Symbol name="star.fill" size={12} color={ink} />
          {words(rating.toFixed(1))}
        </View>
      ) : null}
    </View>
  );
}

/** The one big button. */
export function MainButton({ action, fill, ink, tight = false }: { action: TopAction; fill: string; ink: string; tight?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <PressScale
        to={0.97}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          action.onPress();
        }}
        style={{ height: BUTTON, borderRadius: BUTTON / 2, backgroundColor: fill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: tight ? 7 : 9, paddingHorizontal: 10 }}
      >
        <Symbol name={action.icon} size={tight ? 16 : 18} weight="semibold" color={ink} />
        <RNText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_700Bold", fontSize: tight ? 16 : 17, color: ink, flexShrink: 1 }}>
          {action.label}
        </RNText>
      </PressScale>
    </View>
  );
}

/** One of the round ones beside it. */
export function RoundAction({ action, size = BUTTON, fill, edge, ink }: { action: TopAction; size?: number; fill: string; edge?: string; ink: string }) {
  return (
    <PressScale
      to={0.92}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      onPress={action.onPress}
      hitSlop={{ top: 4, bottom: 4, left: 3, right: 3 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: fill, borderWidth: edge ? StyleSheet.hairlineWidth * 2 : 0, borderColor: edge }}
    >
      <Symbol name={action.icon} size={21} weight="medium" color={ink} />
    </PressScale>
  );
}
