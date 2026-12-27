import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient, Path, Pattern, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";
import { useLook } from "../../lib/appearance";
import { daysToChristmas, FESTIVE, useSeason, type SeasonDay } from "../../lib/season";
import { useReducedMotion } from "../motion";
import { useBurst } from "../Burst";
import { Body, Display } from "../look";

/*
 * Christmas in the redesign (owner, 9 Dec 2026): gingerbread, candy canes and
 * snow, drawn here rather than shipped as pictures so they reach phones over
 * the air. Decoration only: hidden from screen readers and untouchable where
 * it floats over things.
 *
 * Reduce Motion: Reanimated skips straight to the end of an animation when it
 * is on, so on the owner's phone the snow, the storm and the gingerbread man's
 * hop did nothing at all (9 Dec, as the loaders did on 3 Nov). They pass
 * ReduceMotion.Never; under Reduce Motion the snow is thinner and slower, and
 * Settings → Christmas decorations turns all of it off.
 */
const NEVER = ReduceMotion.Never;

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
    t.value = withDelay(
      f.delay,
      withRepeat(withTiming(1, { duration: f.duration, easing: Easing.linear, reduceMotion: NEVER }), -1, false, undefined, NEVER),
      NEVER
    );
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
 * Snow: a light fall over every screen (SeasonSnow), or a storm when the
 * phone is shaken on Home. Thinner and slower under Reduce Motion.
 */
export function Snowfall({ height = 320, count = 18, storm = false }: { height?: number; count?: number; storm?: boolean }) {
  const { width } = useWindowDimensions();
  const look = useLook();
  const reduced = useReducedMotion();
  const flakes = useMemo<Flake[]>(() => {
    const slow = reduced && !storm ? 1.6 : 1;
    const n = reduced && !storm ? Math.ceil(count / 2) : count;
    // Longer falls on taller layers, so a flake crosses a whole screen at the same pace as the top of Home.
    const fall = Math.max(1, height / 340);
    return Array.from({ length: n }, () => ({
      x: Math.random() * width,
      size: storm ? 3 + Math.random() * 6 : 2.5 + Math.random() * 4,
      duration: (storm ? 1600 + Math.random() * 1400 : (6000 + Math.random() * 6000) * Math.sqrt(fall)) * slow,
      delay: Math.random() * (storm ? 900 : 8000),
      sway: 6 + Math.random() * 14,
    }));
  }, [count, storm, width, height, reduced]);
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
  const burst = useBurst();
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
    hop.value = withSequence(
      withTiming(1, { duration: 120, reduceMotion: NEVER }),
      withSpring(0, { damping: 6, stiffness: 220, reduceMotion: NEVER })
    );
    // At five he makes a run for it, off the card and back.
    if (n === 5)
      run.value = withSequence(
        withTiming(260, { duration: 450, easing: Easing.in(Easing.quad), reduceMotion: NEVER }),
        withTiming(-60, { duration: 0, reduceMotion: NEVER }),
        withSpring(0, { damping: 9, reduceMotion: NEVER })
      );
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
        {/* Clear of the canes, like the title: they reach down beside its first line too. */}
        <Body size={14} weight="500" color={XMAS.icing} style={{ opacity: 0.85, paddingRight: 48 }}>
          {words.sub}
        </Body>
        <Pressable
          onPress={(e) => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            burst(e.nativeEvent.pageX, e.nativeEvent.pageY, FESTIVE, 8);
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

/** Festive text colours that read on the look behind them: brighter on the dark looks. */
export function festiveInk(scheme: "light" | "dark"): { red: string; green: string; gold: string } {
  return scheme === "dark"
    ? { red: "#FF6B7A", green: "#5EDB9A", gold: XMAS.gold }
    : { red: XMAS.red, green: XMAS.green, gold: "#B07A0E" };
}

/** Snow over every screen in the season: one layer in the root layout, never in the way of a tap. */
export function SeasonSnow() {
  const { season } = useSeason();
  const { height } = useWindowDimensions();
  if (season !== "christmas") return null;
  return <Snowfall height={height} count={26} />;
}

/** Where the wire, the sockets and the bulbs go along the top of a photo this wide. */
function hang(width: number, index: number) {
  const top = 2;
  const swags = Math.max(1, Math.round(width / 110));
  const step = width / swags;
  const per = Math.max(4, Math.round(step / 25));
  const lean = [0, 2.5, 1, 3.5][index % 4];
  const n = (v: number) => v.toFixed(1);
  const bulbs: { x: number; y: number }[] = [];
  let wire = `M0 ${top}`;
  let sockets = "";
  let glass = "";
  for (let k = 0; k < swags; k += 1) {
    const pull = top + 2 * (k % 2 === 0 ? 11 + lean : 8.5);
    wire += ` Q${n(step * (k + 0.5))} ${n(pull)} ${n(step * (k + 1))} ${top}`;
    for (let i = 0; i < per; i += 1) {
      const t = (i + 0.5) / per;
      const x = step * (k + t);
      const onWire = top * ((1 - t) ** 2 + t ** 2) + 2 * t * (1 - t) * pull;
      const y = onWire + 6;
      sockets += `M${n(x)} ${n(onWire)}v3`;
      glass += `M${n(x - 2.7)} ${n(y)}a2.7 3.6 0 1 0 5.4 0a2.7 3.6 0 1 0 -5.4 0`;
      bulbs.push({ x, y });
    }
  }
  return { wire, sockets, glass, bulbs };
}

/** As far down as the light reaches: only this much of the photo is drawn over. */
const LIT = 58;

/**
 * A string of warm lights along the top of a card's photo in the season
 * (owner, 27 Dec 2026). It took the place of gift ribbons, which looked bad
 * and covered what the photo was of. Still, not twinkling: the owner has had
 * enough animation, and a list full of it would cost every scroll.
 *
 * `index` changes how far a string hangs, so a grid looks put up by hand
 * rather than stamped. `photo` is whether there is one under them: a little
 * dusk is drawn behind the lights then, which on an empty tile is a smudge.
 * Lay it inside a view with the photo's rounded corners and overflow hidden.
 */
export function FairyLights({ width, index = 0, photo = true }: { width: number; index?: number; photo?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { wire, sockets, glass, bulbs } = useMemo(() => hang(width, index), [width, index]);
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: 0, top: 0, width, height: LIT }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={LIT}>
        <Defs>
          <LinearGradient id={`dusk${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0B0616" stopOpacity={0.6} />
            <Stop offset="1" stopColor="#0B0616" stopOpacity={0} />
          </LinearGradient>
          <RadialGradient id={`glow${uid}`}>
            <Stop offset="0" stopColor="#FFE3A0" stopOpacity={1} />
            <Stop offset="0.25" stopColor="#FFBE45" stopOpacity={0.8} />
            <Stop offset="0.5" stopColor="#FFAE2B" stopOpacity={0.26} />
            <Stop offset="1" stopColor="#FFA31C" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {/* Without it, lights over a bright photo don't look lit. */}
        {photo ? <Rect width={width} height={LIT} fill={`url(#dusk${uid})`} /> : null}
        {bulbs.map((b, i) => (
          <Circle key={i} cx={b.x} cy={b.y} r={13} fill={`url(#glow${uid})`} />
        ))}
        <Path d={wire} stroke="#1B120B" strokeOpacity={0.8} strokeWidth={1.2} fill="none" />
        <Path d={sockets} stroke="#1B120B" strokeWidth={2.6} fill="none" />
        <Path d={glass} fill="#FFF6DC" />
      </Svg>
    </View>
  );
}

/**
 * Durobot's wallpaper in the season: snowflakes, stars, candy canes and
 * sweets, faint enough that the conversation stays the thing you read.
 */
export function FestivePattern() {
  const look = useLook();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const dark = look.scheme === "dark";
  const ink = festiveInk(look.scheme);
  const flake = dark ? "#FFFFFF" : "#7F9BBE";
  const op = dark ? 0.13 : 0.16;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={`fest${uid}`} x="0" y="0" width="132" height="132" patternUnits="userSpaceOnUse">
            {/* A snowflake. */}
            <G transform="translate(22 24)" opacity={op * 1.4}>
              <Path d="M0 -9 L0 9 M-7.8 -4.5 L7.8 4.5 M-7.8 4.5 L7.8 -4.5" stroke={flake} strokeWidth="1.6" strokeLinecap="round" />
              <Path d="M-3 -6.5 L0 -4 L3 -6.5 M-3 6.5 L0 4 L3 6.5" stroke={flake} strokeWidth="1.2" fill="none" strokeLinecap="round" />
            </G>
            {/* A star. */}
            <G transform="translate(96 30)" opacity={op * 1.5}>
              <Polygon points="0,-8 2.4,-2.5 8,-2.5 3.5,1.2 5.2,7 0,3.6 -5.2,7 -3.5,1.2 -8,-2.5 -2.4,-2.5" fill={ink.gold} />
            </G>
            {/* A candy cane. */}
            <G transform="translate(70 70) rotate(-18)" opacity={op * 1.6}>
              <Path d="M4 22 L4 4 A5 5 0 0 0 -6 4" stroke={dark ? "#FFFFFF" : "#F4D6DA"} strokeWidth="4" fill="none" strokeLinecap="round" />
              <Path d="M4 22 L4 4 A5 5 0 0 0 -6 4" stroke={ink.red} strokeWidth="4" fill="none" strokeDasharray="3 3" />
            </G>
            {/* A small snowflake and two sweets. */}
            <G transform="translate(30 104)" opacity={op}>
              <Path d="M0 -6 L0 6 M-5.2 -3 L5.2 3 M-5.2 3 L5.2 -3" stroke={flake} strokeWidth="1.4" strokeLinecap="round" />
            </G>
            <Circle cx="112" cy="108" r="3.2" fill={ink.red} opacity={op * 1.4} />
            <Circle cx="54" cy="44" r="2.6" fill={ink.green} opacity={op * 1.4} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#fest${uid})`} />
      </Svg>
    </View>
  );
}
