import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Path, Pattern, Polygon, Rect } from "react-native-svg";
import { useLook } from "../../lib/appearance";
import { daysToChristmas, type SeasonDay } from "../../lib/season";
import { useReducedMotion } from "../motion";
import { Body, Display } from "../look";

/*
 * Christmas in the redesign (owner, 9 Dec 2026): gingerbread, candy canes and
 * snow, drawn here rather than shipped as pictures so they reach phones over
 * the air. Decoration only: hidden from screen readers, untouchable where it
 * floats over things, and still under Reduce Motion.
 */

export const XMAS = {
  red: "#C8102E",
  deepRed: "#7E1020",
  green: "#1F7A4D",
  ginger: "#B8692E",
  gingerDark: "#8A4A1C",
  icing: "#FFF8EE",
  gold: "#F2C14E",
} as const;

/** A gingerbread man, iced. `bitten` takes a bite out of his head, in the colour behind him. */
export function Gingerbread({ size = 64, bitten = false, behind = XMAS.deepRed }: { size?: number; bitten?: boolean; behind?: string }) {
  return (
    <Svg width={size} height={size * 1.2} viewBox="0 0 100 120">
      {/* Arms, body, legs, head: one dough. */}
      <Rect x="10" y="42" width="80" height="20" rx="10" fill={XMAS.ginger} />
      <Rect x="30" y="38" width="40" height="50" rx="16" fill={XMAS.ginger} />
      <Rect x="29" y="72" width="18" height="44" rx="9" fill={XMAS.ginger} transform="rotate(12 38 80)" />
      <Rect x="53" y="72" width="18" height="44" rx="9" fill={XMAS.ginger} transform="rotate(-12 62 80)" />
      <Circle cx="50" cy="24" r="21" fill={XMAS.ginger} />
      {/* Icing at the wrists and ankles. */}
      <Path d="M20 45 q3 4 0 8 q-3 4 0 8" stroke={XMAS.icing} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Path d="M80 45 q-3 4 0 8 q3 4 0 8" stroke={XMAS.icing} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Path d="M27 108 q5 -3 10 0 q5 3 10 0" stroke={XMAS.icing} strokeWidth="2.6" fill="none" strokeLinecap="round" transform="rotate(12 38 108)" />
      <Path d="M53 108 q5 -3 10 0 q5 3 10 0" stroke={XMAS.icing} strokeWidth="2.6" fill="none" strokeLinecap="round" transform="rotate(-12 62 108)" />
      {/* Face. */}
      <Circle cx="43" cy="20" r="3.2" fill="#3B2314" />
      <Circle cx="57" cy="20" r="3.2" fill="#3B2314" />
      <Path d="M41 30 Q50 38 59 30" stroke={XMAS.icing} strokeWidth="2.8" fill="none" strokeLinecap="round" />
      {/* Sweets for buttons. */}
      <Circle cx="50" cy="52" r="4" fill={XMAS.red} />
      <Circle cx="50" cy="64" r="4" fill={XMAS.green} />
      <Circle cx="50" cy="76" r="4" fill={XMAS.red} />
      {bitten ? (
        <>
          <Circle cx="68" cy="6" r="10" fill={behind} />
          <Circle cx="73" cy="17" r="8" fill={behind} />
          <Circle cx="60" cy="0" r="8" fill={behind} />
        </>
      ) : null}
    </Svg>
  );
}

/** A candy cane: a white stroke with red dashes along it, so the stripes follow the hook. */
export function CandyCane({ size = 40, flip = false }: { size?: number; flip?: boolean }) {
  const d = "M26 96 L26 30 A11 11 0 0 0 4 30";
  return (
    <Svg width={size * 0.4} height={size} viewBox="0 0 40 100" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Path d={d} stroke="#FFFFFF" strokeWidth="9" fill="none" strokeLinecap="round" />
      <Path d={d} stroke={XMAS.red} strokeWidth="9" fill="none" strokeDasharray="7 7" />
    </Svg>
  );
}

/** Red and white stripes with a green edge, along the top of Home. */
export function CandyCaneBand() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={14}>
        <Defs>
          <Pattern id={`cane${uid}`} x="0" y="0" width="20" height="10" patternUnits="userSpaceOnUse">
            <Rect x="0" y="0" width="20" height="10" fill="#FFFFFF" />
            <Polygon points="0,10 10,0 20,0 10,10" fill={XMAS.red} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="10" fill={`url(#cane${uid})`} />
        <Rect x="0" y="10" width="100%" height="4" fill={XMAS.green} />
      </Svg>
    </View>
  );
}

/** A small Santa hat, worn by Durobot's orb in the season. */
export function SantaHat({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Path d="M5 30 C8 14 18 4 30 6 C34 7 36 12 35 16 C30 12 24 14 22 30 Z" fill={XMAS.red} />
      <Rect x="2" y="27" width="24" height="8" rx="4" fill="#FFFFFF" />
      <Circle cx="35" cy="17" r="4.5" fill="#FFFFFF" />
    </Svg>
  );
}

type Flake = { x: number; size: number; duration: number; delay: number; sway: number };

function OneFlake({ f, height, color }: { f: Flake; height: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(f.delay, withRepeat(withTiming(1, { duration: f.duration, easing: Easing.linear }), -1, false));
  }, [f.delay, f.duration, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.05 ? t.value * 20 : t.value > 0.85 ? (1 - t.value) / 0.15 : 1,
    transform: [{ translateY: -12 + t.value * (height + 24) }, { translateX: Math.sin(t.value * Math.PI * 4) * f.sway }],
  }));
  return (
    <Animated.View
      style={[
        { position: "absolute", top: 0, left: f.x, width: f.size, height: f.size, borderRadius: f.size / 2, backgroundColor: color, opacity: 0 },
        style,
      ]}
    />
  );
}

/**
 * Snow falling over the top of Home: a light fall, or a storm when the phone
 * is shaken. Nothing at all under Reduce Motion.
 */
export function Snowfall({ height = 320, count = 18, storm = false }: { height?: number; count?: number; storm?: boolean }) {
  const { width } = useWindowDimensions();
  const look = useLook();
  const reduced = useReducedMotion();
  const flakes = useMemo<Flake[]>(
    () =>
      Array.from({ length: count }, () => ({
        x: Math.random() * width,
        size: storm ? 3 + Math.random() * 6 : 2.5 + Math.random() * 4,
        duration: storm ? 1600 + Math.random() * 1400 : 6000 + Math.random() * 6000,
        delay: Math.random() * (storm ? 900 : 6000),
        sway: 6 + Math.random() * 14,
      })),
    [count, storm, width]
  );
  if (reduced) return null;
  const color = look.scheme === "light" ? "rgba(150, 175, 205, 0.75)" : "rgba(255, 255, 255, 0.8)";
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height, overflow: "hidden" }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {flakes.map((f, i) => (
        <OneFlake key={i} f={f} height={height} color={color} />
      ))}
    </View>
  );
}

/** What the card says, on the days that have their own words. */
function cardWords(day: SeasonDay, now = new Date()): { title: string; sub: string } {
  const year = now.getFullYear();
  switch (day) {
    case "eve":
      return { title: "It's Christmas Eve", sub: "One more sleep. Plan tonight, priced." };
    case "christmas":
      return { title: "Merry Christmas!", sub: "Many places keep holiday hours today, so call ahead." };
    case "boxing":
      return { title: "Happy Boxing Day", sub: "Leftovers, or out with everyone? Plan it." };
    case "nye":
      return { title: `Last night of ${year}`, sub: "See the year out somewhere good." };
    case "newyear":
      return { title: `Happy New Year!`, sub: `Start ${year} with a good one.` };
    default: {
      const left = daysToChristmas(now);
      if (left != null && left > 0) {
        return { title: left === 1 ? "1 sleep to Christmas" : `${left} sleeps to Christmas`, sub: "Christmas outings, planned and priced." };
      }
      return { title: "Detty December", sub: "Out with everyone? We plan it all, with real prices." };
    }
  }
}

/** What the gingerbread man says when poked, by the number of pokes. */
const POKES: Record<number, string> = {
  3: "Run, run, as fast as you can!",
  5: "You can't catch me!",
  7: "Hey! I'm not dessert.",
  12: "Fine. Merry Christmas. 🍪",
};

/**
 * The season's card on Home: the gingerbread man, two candy canes, the
 * countdown or the day, and a way into a plan.
 *
 * The easter egg: poke him. He hops, then talks, then runs, and at seven
 * somebody takes a bite.
 */
export function ChristmasCard({ day, onPlan }: { day: SeasonDay; onPlan: () => void }) {
  const reduced = useReducedMotion();
  const words = cardWords(day);
  const [pokes, setPokes] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const hush = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hop = useSharedValue(0);
  const run = useSharedValue(0);

  useEffect(() => () => {
    if (hush.current) clearTimeout(hush.current);
  }, []);

  const man = useAnimatedStyle(() => ({
    transform: [{ translateY: -hop.value * 14 }, { translateX: run.value }, { rotate: `${hop.value * -8}deg` }],
  }));

  function poke() {
    const n = pokes + 1;
    setPokes(n);
    void Haptics.impactAsync(n === 7 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
    if (!reduced) {
      hop.value = withSequence(withTiming(1, { duration: 120 }), withSpring(0, { damping: 6, stiffness: 220 }));
      // At five he makes a run for it, off the card and back.
      if (n === 5) run.value = withSequence(withTiming(260, { duration: 450, easing: Easing.in(Easing.quad) }), withTiming(-60, { duration: 0 }), withSpring(0, { damping: 9 }));
    }
    const line = POKES[n];
    if (line) {
      setSaid(line);
      if (hush.current) clearTimeout(hush.current);
      hush.current = setTimeout(() => setSaid(null), 2600);
    }
  }

  return (
    <View
      style={{
        borderRadius: 26,
        backgroundColor: XMAS.deepRed,
        padding: 16,
        paddingLeft: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        overflow: "hidden",
      }}
    >
      {/* Candy canes hooked over the top corner. */}
      <View style={{ position: "absolute", right: 16, top: 12, flexDirection: "row", alignItems: "flex-start", gap: 4 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CandyCane size={50} flip />
        <CandyCane size={40} />
      </View>

      <Pressable onPress={poke} accessibilityRole="button" accessibilityLabel="The gingerbread man. Poke him." hitSlop={8}>
        <Animated.View style={man}>
          <Gingerbread size={64} bitten={pokes >= 7} behind={XMAS.deepRed} />
        </Animated.View>
      </Pressable>

      <View style={{ flex: 1, gap: 4 }}>
        {said ? (
          <View style={{ alignSelf: "flex-start", backgroundColor: XMAS.icing, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Body size={13} weight="700" color={XMAS.deepRed}>
              {said}
            </Body>
          </View>
        ) : (
          <Display size={22} weight="700" color={XMAS.icing} style={{ paddingRight: 52 }}>
            {words.title}
          </Display>
        )}
        <Body size={14} weight="500" color={XMAS.icing} style={{ opacity: 0.85 }}>
          {words.sub}
        </Body>
        <Pressable
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onPlan();
          }}
          accessibilityRole="button"
          accessibilityLabel="Plan a night. We plan it all, with real prices."
          style={({ pressed }) => ({
            alignSelf: "flex-start",
            marginTop: 6,
            backgroundColor: XMAS.icing,
            borderRadius: 18,
            paddingHorizontal: 14,
            height: 36,
            justifyContent: "center",
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Body size={14} weight="700" color={XMAS.deepRed}>
            Plan a night
          </Body>
        </Pressable>
      </View>
    </View>
  );
}
