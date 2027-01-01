import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text as RNText, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import Animated, { runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Symbol } from "../Symbol";
import { Body } from "../look";
import { PressScale, useReducedMotion } from "../motion";
import { DurobotOrb } from "../redesign/DurobotOrb";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import type { Look, LookId } from "../../lib/looks";

/*
 * The top of Home (owner, 1 Jan 2027): a photo most of the screen tall, with
 * what it is for written across it. Swipe, or tap a name under it, for another.
 * The photo and its words move; what is done with them, the tags and the
 * buttons, stays where the thumb is.
 */

export interface HeroPage {
  id: string;
  /** Across the photo, broken where it should break. */
  word: string;
  /** The same in the row of names. */
  name: string;
  photo: string | null;
  /** Whose photo it is: a tag on it opens the place. */
  place: { id: string; name: string } | null;
}

/** From the foot of the photo up to the words, until what is in between (the tags, the buttons and the names) has been measured. */
const FOOT = 194;
/** Between the tags and the words over them. */
const AIR = 18;
/** Behind a photo that has not come, or on a phone that has never been online: the look's own dusk. */
const DUSK: Record<LookId, [string, string, string]> = {
  kente: ["#4A3515", "#241B0F", "#12100C"],
  night: ["#452B78", "#1B1336", "#0C0A16"],
  daylight: ["#4A2034", "#1B1720", "#0B0B0F"],
};
const DARK: Record<LookId, string> = { kente: "8, 6, 3", night: "9, 7, 18", daylight: "8, 7, 10" };

/** The words at the size that fits: two short lines large, one long word smaller. */
function wordSize(word: string, width: number): number {
  const longest = Math.max(...word.split("\n").map((l) => l.length));
  return Math.round(Math.min(80, width * 0.193, (width - GUTTER * 2) / (longest * 0.56)));
}

function Page({
  p,
  i,
  x,
  width,
  height,
  top,
  foot,
  current,
  load,
  still,
  look,
  onPlace,
}: {
  p: HeroPage;
  i: number;
  x: SharedValue<number>;
  width: number;
  height: number;
  top: number;
  foot: number;
  current: boolean;
  /** This one or beside it: the others are asked for when they come near. */
  load: boolean;
  still: boolean;
  look: Look;
  onPlace: (id: string) => void;
}) {
  // The photo moves slower than the page over it, as if seen through a window.
  const drift = useAnimatedStyle(() => ({ transform: [{ translateX: still ? 0 : (x.value - i * width) * 0.3 }] }), [still, i, width]);
  const size = wordSize(p.word, width);
  const dark = DARK[look.id];
  // Android cuts letters off at the edge of their box, so it is a little larger than the lines.
  const room = Math.round(size * 0.16);
  return (
    <View
      style={{ width, height, overflow: "hidden", backgroundColor: DUSK[look.id][2] }}
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
    >
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <LinearGradient colors={DUSK[look.id]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
        {load && p.photo ? <Image source={{ uri: p.photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={260} recyclingKey={p.photo} /> : null}
      </Animated.View>
      <LinearGradient
        pointerEvents="none"
        colors={[`rgba(${dark}, 0.62)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0.56)`, `rgba(${dark}, 0.78)`, `rgba(${dark}, 0.97)`]}
        locations={[0, 0.23, 0.34, 0.58, 0.74, 1]}
        style={StyleSheet.absoluteFill}
      />
      <RNText
        accessibilityRole="header"
        accessibilityLabel={p.name}
        maxFontSizeMultiplier={1.1}
        style={{
          position: "absolute",
          left: GUTTER,
          right: 0,
          bottom: foot - room,
          paddingVertical: room,
          fontFamily: look.display["800"],
          fontSize: size,
          lineHeight: Math.round(size * 0.92),
          letterSpacing: -size * 0.045,
          color: "#FFFFFF",
        }}
      >
        {p.word}
      </RNText>
      {p.place ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`The photo is of ${p.place.name}. See the place`}
          onPress={() => onPlace(p.place!.id)}
          hitSlop={10}
          style={({ pressed }) => ({ position: "absolute", right: GUTTER, top: top + 58, maxWidth: width * 0.7, opacity: pressed ? 0.7 : 1 })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingLeft: 12, paddingRight: 10, borderRadius: 15, backgroundColor: `rgba(${dark}, 0.46)` }}>
            <Body size={13.5} weight="600" color="#FFFFFF" numberOfLines={1} style={{ flexShrink: 1 }}>
              {p.place.name}
            </Body>
            <Symbol name="arrow.right" size={10} weight="bold" color="#FFFFFF" />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
const MemoPage = memo(Page);

export function HomeHero({
  pages,
  at,
  onAt,
  more,
  height,
  top,
  y,
  header,
  tags,
  actions,
  onPlace,
}: {
  pages: HeroPage[];
  /** The one showing. */
  at: string;
  onAt: (id: string) => void;
  /** After the last name: everything that has no photo of its own. */
  more: { name: string; onPress: () => void };
  height: number;
  /** Where the phone's own clock ends. */
  top: number;
  /** How far the whole of Home has been scrolled: pulled down, the photo grows to fill the gap. */
  y: SharedValue<number>;
  header: ReactNode;
  tags: ReactNode;
  actions: ReactNode;
  onPlace: (id: string) => void;
}) {
  const look = useLook();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const index = Math.max(0, pages.findIndex((p) => p.id === at));
  const pager = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(index * width);
  const [foot, setFoot] = useState(FOOT);

  // Where it opens, once and for all: an iPhone jumps to this again whenever it changes, and would do so in the middle of a swipe.
  const [opens] = useState(() => ({ x: index * width, y: 0 }));
  // Where the pager itself is, and how many pages it had then.
  const shown = useRef({ index, count: pages.length, width });
  const now = useRef({ pages, onAt });
  now.current = { pages, onAt };

  const settled = useCallback((i: number) => {
    const p = now.current.pages[i];
    if (!p || shown.current.index === i) return;
    shown.current = { ...shown.current, index: i };
    void Haptics.selectionAsync();
    now.current.onAt(p.id);
  }, []);
  const scrolled = useAnimatedScrollHandler({ onScroll: (e) => void (x.value = e.contentOffset.x) });
  useAnimatedReaction(
    () => Math.round(x.value / width),
    (i, was) => {
      if (was !== null && i !== was) runOnJS(settled)(i);
    },
    [width, settled]
  );

  // Told to be somewhere else: by a name under the photo, or because a page was put in front of this one.
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = { index, count: pages.length, width };
    if (was.index === index && was.width === width) return;
    const beside = Math.abs(was.index - index) === 1 && was.count === pages.length && was.width === width && !still;
    // Further off it is simply there: the photos on the way are not asked for.
    if (!beside) x.value = index * width;
    pager.current?.scrollTo({ x: index * width, y: 0, animated: beside });
  }, [index, width, pages.length, pager, still, x]);
  // The same again once the pages have been laid out: until then there is nowhere to scroll to.
  const laid = useCallback(() => pager.current?.scrollTo({ x: shown.current.index * shown.current.width, y: 0, animated: false }), [pager]);

  const grows = useAnimatedStyle(
    () => (y.value < 0 ? { transform: [{ translateY: y.value / 2 }, { scale: 1 - y.value / height }] } : { transform: [{ translateY: 0 }, { scale: 1 }] }),
    [height]
  );

  return (
    <View style={{ height, width }}>
      <Animated.View style={[StyleSheet.absoluteFill, grows]}>
        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          directionalLockEnabled
          bounces={false}
          overScrollMode="never"
          scrollsToTop={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={scrolled}
          onContentSizeChange={laid}
          contentOffset={opens}
          style={{ flex: 1 }}
        >
          {pages.map((p, i) => (
            <MemoPage
              key={p.id}
              p={p}
              i={i}
              x={x}
              width={width}
              height={height}
              top={top}
              foot={foot}
              current={i === index}
              load={Math.abs(i - index) <= 1}
              still={still}
              look={look}
              onPlace={onPlace}
            />
          ))}
        </Animated.ScrollView>
      </Animated.View>

      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: top, justifyContent: "space-between" }]}>
        <View pointerEvents="box-none" style={{ paddingHorizontal: GUTTER }}>
          {header}
        </View>
        <View
          pointerEvents="box-none"
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height) + AIR;
            setFoot((was) => (Math.abs(was - h) > 1 ? h : was));
          }}
        >
          {tags}
          <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: GUTTER, marginTop: 12 }}>{actions}</View>
          <Names pages={pages} at={at} onAt={onAt} more={more} accent={look.colors.accent} width={width} />
        </View>
      </View>
    </View>
  );
}

/** What else it could be for, by name. The one showing is underlined and kept in sight. */
function Names({ pages, at, onAt, more, accent, width }: { pages: HeroPage[]; at: string; onAt: (id: string) => void; more: { name: string; onPress: () => void }; accent: string; width: number }) {
  const row = useRef<ScrollView>(null);
  const where = useRef<Record<string, { x: number; width: number }>>({});
  const show = useCallback(
    (animated: boolean) => {
      const spot = where.current[at];
      if (spot) row.current?.scrollTo({ x: Math.max(0, spot.x - (width - spot.width) / 2), animated });
    },
    [at, width]
  );
  useEffect(() => show(true), [show]);

  const name = (id: string, text: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={id}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      onLayout={(e) => {
        const first = !where.current[id];
        where.current[id] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width };
        // Opening on one further along: there from the start, not scrolled to.
        if (first && on) show(false);
      }}
      style={({ pressed }) => ({ paddingTop: 18, paddingBottom: 18, opacity: pressed ? 0.6 : 1 })}
    >
      <Body size={16} weight={on ? "700" : "600"} color={on ? "#FFFFFF" : "rgba(255, 255, 255, 0.66)"}>
        {text}
      </Body>
      <View style={{ height: 3, marginTop: 6, borderRadius: 2, backgroundColor: on ? accent : "transparent" }} />
    </Pressable>
  );

  return (
    <ScrollView
      ref={row}
      horizontal
      scrollsToTop={false}
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={() => show(false)}
      contentContainerStyle={{ gap: 22, paddingHorizontal: GUTTER }}
      style={{ flexGrow: 0 }}
    >
      {pages.map((p) =>
        name(p.id, p.name, p.id === at, () => {
          if (p.id === at) return;
          void Haptics.selectionAsync();
          onAt(p.id);
        })
      )}
      {name("more", more.name, false, more.onPress)}
    </ScrollView>
  );
}

/* ── what sits on the photo ───────────────────────────────────────────── */

/** Clear glass over a photo, the same in every look. */
export function OnPhoto({ children, radius, style }: { children: ReactNode; radius: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: radius, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.24)" }, style]}>
      <BlurView intensity={26} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255, 255, 255, 0.15)" }]} />
      {children}
    </View>
  );
}

export interface Tag {
  id: string;
  icon?: "person.2.fill" | "slider.horizontal.3";
  text?: string;
  label: string;
  onPress: () => void;
}

/** The answers, each opening its own question. */
export function Tags({ tags }: { tags: Tag[] }) {
  const { width } = useWindowDimensions();
  // By itself, a tag has the whole row for its words.
  const most = tags.length === 1 ? width - GUTTER * 2 - 30 : 260;
  return (
    <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: GUTTER }} style={{ flexGrow: 0 }}>
      {tags.map((t) => (
        <PressScale key={t.id} to={0.94} accessibilityRole="button" accessibilityLabel={t.label} onPress={t.onPress} hitSlop={{ top: 8, bottom: 5, left: 3, right: 3 }}>
          <OnPhoto radius={19} style={{ height: 38, minWidth: 42, paddingHorizontal: t.text ? 14 : 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            {t.icon ? <Symbol name={t.icon} size={14} weight="semibold" color="#FFFFFF" /> : null}
            {t.text ? (
              <RNText numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontFamily: "Figtree_600SemiBold", fontSize: 15, color: "#FFFFFF", maxWidth: most }}>
                {t.text}
              </RNText>
            ) : null}
          </OnPhoto>
        </PressScale>
      ))}
    </ScrollView>
  );
}

/** Durobot, beside the big button. */
export function AskButton({ onPress }: { onPress: () => void }) {
  return (
    <PressScale to={0.95} accessibilityRole="button" accessibilityLabel="Ask Durobot anything" onPress={onPress}>
      <OnPhoto radius={30} style={{ height: 60, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 9, paddingRight: 20 }}>
        <DurobotOrb size={40} />
        <RNText maxFontSizeMultiplier={1.15} style={{ fontFamily: "Figtree_700Bold", fontSize: 17, color: "#FFFFFF" }}>
          Ask
        </RNText>
      </OnPhoto>
    </PressScale>
  );
}

/** The one big button. White in Daylight, whose own is black and would be lost in the dark of the photo. */
export function GoButton({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  const look = useLook();
  const light = look.id === "daylight";
  const ink = light ? "#0B0B0F" : look.onPrimary;
  return (
    <View style={{ flex: 1 }}>
      <PressScale
        to={0.97}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPress();
        }}
        style={{ height: 60, borderRadius: 30, backgroundColor: light ? "#FFFFFF" : look.primary, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingLeft: 26, paddingRight: 22 }}
      >
        <RNText numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontFamily: "Figtree_700Bold", fontSize: 18, color: ink, flexShrink: 1 }}>
          {text}
        </RNText>
        <Symbol name="arrow.right" size={17} weight="bold" color={ink} />
      </PressScale>
    </View>
  );
}
