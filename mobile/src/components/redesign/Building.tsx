import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
  type WithTimingConfig,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import { KENTE } from "../../lib/looks";
import type { BuildStep } from "../../lib/whileBuilding";
import { Body, Display } from "../look";
import { Streets } from "./DrawnRouteMap";

/*
 * A trip being built (TripBuilding.tsx), from 27 Dec 2026: the map searches, a ring going out over it and lighting up
 * the places on it, and its rows roll through what they could be. The words that roll and the arc that turns are a
 * plan's too (plan/PlanBuilding.tsx), which had the rest of this until it got its own on 2 Jan 2027.
 *
 * Every movement here is a transform or an opacity through Reanimated, the way the snow already played on the owner's
 * phone, and none of it rests under Reduce Motion: like the system's own spinner, the movement is what says something
 * is happening (3 Nov 2026).
 */

export type Pt = { x: number; y: number };
export type Tone = { bg: string; fg: string };

const NEVER = ReduceMotion.Never;
const OUT = Easing.out(Easing.cubic);
const glide = (to: number, duration: number, easing: WithTimingConfig["easing"] = Easing.inOut(Easing.cubic)) =>
  withTiming(to, { duration, easing, reduceMotion: NEVER });

/* ── Small movements ──────────────────────────────────────────────────── */

/** Comes up into its place, once. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const up = useSharedValue(0);
  useEffect(() => {
    up.value = withDelay(delay, glide(1, 300, OUT), NEVER);
  }, [delay, up]);
  const at = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ translateY: (1 - up.value) * 12 }] }));
  return <Animated.View style={[style, at]}>{children}</Animated.View>;
}

function RollerSlot({ k, turn, tall, children }: { k: number; turn: SharedValue<number>; tall: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    // Where this slot is: 0 in view, 1 waiting underneath, on its way to -1 above. Two rolls bring it round again.
    let d = (((k - turn.value) % 2) + 2) % 2;
    if (d > 1) d -= 2;
    return { opacity: Math.max(0, 1 - Math.abs(d) * 1.2), transform: [{ translateY: d * tall }] };
  }, [k, tall]);
  return <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0 }, style]}>{children}</Animated.View>;
}

/**
 * Words that roll up to the next ones whenever `show` changes. Two slots take turns: the one out of sight is
 * rewritten, then both move, so nothing changes where it can be seen. `size` stands in for one of them, unseen, and
 * sets the height: real letters, because a blank has none in a browser.
 */
export function Roller({ show, size, children }: { show: string; size: ReactNode; children: ReactNode }) {
  const [state, setState] = useState<{ rolls: number; slots: [ReactNode, ReactNode] }>({ rolls: 0, slots: [children, null] });
  const [tall, setTall] = useState(38);
  const turn = useSharedValue(0);
  const last = useRef(show);
  useEffect(() => {
    if (last.current === show) return;
    last.current = show;
    setState((s) => {
      const rolls = s.rolls + 1;
      return { rolls, slots: rolls % 2 ? [s.slots[0], children] : [children, s.slots[1]] };
    });
    // The words belong to `show`: only a change of it rolls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);
  useEffect(() => {
    if (state.rolls) turn.value = glide(state.rolls, 420);
  }, [state.rolls, turn]);
  return (
    <View style={{ overflow: "hidden" }} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
      <View style={{ opacity: 0 }}>{size}</View>
      <RollerSlot k={0} turn={turn} tall={tall}>
        {state.slots[0]}
      </RollerSlot>
      <RollerSlot k={1} turn={turn} tall={tall}>
        {state.slots[1]}
      </RollerSlot>
    </View>
  );
}

/* ── The map, searching ───────────────────────────────────────────────── */

/** How long the ring takes to cross the map, and how many times it may: longer than a plan is ever waited for. */
const TURN_MS = 2600;
const TURNS = 60;
const PIN = 26;

type PinNumbers = {
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** 0 not here yet, 1 here. */
  shown: SharedValue<number>;
  /** How high it is, mid-hop. */
  lift: SharedValue<number>;
  /** The ring it leaves where it comes down. */
  ring: SharedValue<number>;
};

function usePin(): PinNumbers {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const shown = useSharedValue(0);
  const lift = useSharedValue(0);
  const ring = useSharedValue(1);
  return useMemo(() => ({ x, y, shown, lift, ring }), [x, y, shown, lift, ring]);
}

/** Drops a pin where it is wanted the first time, and hops it there after that. */
function sendPin(pin: PinNumbers, to: Pt, first: boolean) {
  if (first) {
    pin.x.value = to.x;
    pin.y.value = to.y;
    pin.shown.value = glide(1, 380, Easing.out(Easing.back(1.7)));
  } else {
    pin.x.value = glide(to.x, 520);
    pin.y.value = glide(to.y, 520);
    pin.shown.value = glide(1, 200);
    pin.lift.value = withSequence(glide(1, 260, Easing.out(Easing.quad)), glide(0, 260, Easing.in(Easing.quad)));
  }
  pin.ring.value = 0;
  pin.ring.value = withDelay(first ? 260 : 480, glide(1, 700, OUT), NEVER);
}

function Pin({ at, n, tone }: { at: PinNumbers; n: number; tone: Tone }) {
  const look = useLook();
  const body = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, at.shown.value * 1.6)),
    transform: [
      { translateX: at.x.value - PIN / 2 },
      { translateY: at.y.value - PIN / 2 - at.lift.value * 13 - (1 - at.shown.value) * 24 },
      { scale: 1 + at.lift.value * 0.18 },
    ],
  }));
  const ring = useAnimatedStyle(() => ({
    opacity: at.ring.value > 0 && at.ring.value < 1 ? (1 - at.ring.value) * 0.7 * at.shown.value : 0,
    transform: [{ translateX: at.x.value - 30 }, { translateY: at.y.value - 30 }, { scale: 0.4 + at.ring.value * 0.6 }],
  }));
  return (
    <>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: tone.bg }, ring]} />
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            width: PIN,
            height: PIN,
            borderRadius: PIN / 2,
            backgroundColor: tone.bg,
            borderWidth: 2,
            borderColor: look.id === "daylight" && tone.bg === look.third ? look.colors.borderStrong : look.colors.background,
            alignItems: "center",
            justifyContent: "center",
          },
          body,
        ]}
      >
        <Body size={12} weight="700" color={tone.fg} style={{ lineHeight: 15 }}>
          {String(n)}
        </Body>
      </Animated.View>
    </>
  );
}

/** The line between two pins, keeping hold of both wherever they go. */
function Leg({ a, b, ink }: { a: PinNumbers; b: PinNumbers; ink: string }) {
  const style = useAnimatedStyle(() => {
    const dx = b.x.value - a.x.value;
    const dy = b.y.value - a.y.value;
    return {
      opacity: Math.max(0, Math.min(1, a.shown.value, b.shown.value)),
      transform: [
        { translateX: (a.x.value + b.x.value) / 2 - 50 },
        { translateY: (a.y.value + b.y.value) / 2 - 7 },
        { rotate: `${Math.atan2(dy, dx)}rad` },
        { scaleX: Math.max(0.01, Math.hypot(dx, dy) / 100) },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: 100, height: 14, justifyContent: "center" }, style]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ink, opacity: 0.16 }]} />
      <View style={{ height: 4, backgroundColor: ink }} />
    </Animated.View>
  );
}

/** A place: unseen until the ring first passes over it, bright as it passes, dim in between. */
const Dot = memo(function Dot({ x, y, far, first, clock, color }: Pt & { far: number; first: number; clock: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => {
    const t = clock.value - far;
    if (t < first) return { opacity: 0, transform: [{ scale: 0.2 }] };
    const lit = Math.max(0, 1 - (t - Math.floor(t)) * 2.2);
    const born = Math.min(1, (t - first) * 7);
    return { opacity: born * (0.3 + 0.62 * lit), transform: [{ scale: born * (1 + 0.6 * lit) }] };
  }, [far, first]);
  return <Animated.View style={[{ position: "absolute", left: x - 3, top: y - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: color }, style]} />;
});

/** The ring going out over the map. `behind` sets a second one half a turn after the first. */
function Sweep({ from, reach, clock, behind = 0, ink }: { from: Pt; reach: number; clock: SharedValue<number>; behind?: number; ink: string }) {
  const style = useAnimatedStyle(() => {
    const t = clock.value - behind;
    const p = t < 0 ? 0 : t - Math.floor(t);
    return { opacity: t < 0 ? 0 : (1 - p) * (behind ? 0.22 : 0.5), transform: [{ scale: Math.max(0.01, p) }] };
  }, [behind]);
  return (
    <Animated.View
      style={[
        { position: "absolute", left: from.x - reach, top: from.y - reach, width: reach * 2, height: reach * 2, borderRadius: reach, borderWidth: 2, borderColor: ink },
        style,
      ]}
    />
  );
}

/** Something on its way along the first leg, over and over (a trip's bus). */
function Runner({ a, b, ink }: { a: PinNumbers; b: PinNumbers; ink: string }) {
  const look = useLook();
  const run = useSharedValue(0);
  useEffect(() => {
    run.value = withRepeat(glide(1, 1900), -1, false, undefined, NEVER);
    return () => cancelAnimation(run);
  }, [run]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(a.shown.value, b.shown.value) * Math.min(1, run.value * 8, (1 - run.value) * 8),
    transform: [{ translateX: a.x.value + (b.x.value - a.x.value) * run.value - 7 }, { translateY: a.y.value + (b.y.value - a.y.value) * run.value - 7 }],
  }));
  return (
    <Animated.View
      style={[{ position: "absolute", left: 0, top: 0, width: 14, height: 14, borderRadius: 7, backgroundColor: look.colors.text, borderWidth: 3, borderColor: ink }, style]}
    />
  );
}

/** The map while it is built. Pins stand at `targets`; a new spot for one makes it hop there. */
export function TryMap({
  width,
  height,
  top,
  dots,
  from,
  targets,
  tones,
  names,
  running = false,
}: {
  width: number;
  height: number;
  /** The status bar's height, over the map. */
  top: number;
  dots: Pt[];
  /** Where the search goes out from. */
  from: Pt;
  /** Where each stop is now, or null when it has nowhere yet. */
  targets: (Pt | null)[];
  tones: Tone[];
  /** What to call pins that stay where they are (a trip's two ends). */
  names?: string[];
  running?: boolean;
}) {
  const look = useLook();
  const { text } = useRoom();
  const ink = look.id === "daylight" ? look.colors.accent : look.primary;

  const clock = useSharedValue(0);
  const [began] = useState(() => Date.now());
  useEffect(() => {
    clock.value = withTiming(TURNS, { duration: TURNS * TURN_MS, easing: Easing.linear, reduceMotion: NEVER });
    return () => cancelAnimation(clock);
  }, [clock]);

  // How far out the ring goes: past the furthest place.
  const reach = useMemo(() => Math.max(150, ...dots.map((d) => Math.hypot(d.x - from.x, d.y - from.y) + 16)), [dots, from]);
  const sky = useMemo(() => {
    const now = (Date.now() - began) / TURN_MS;
    // Each place waits for the ring to come by once more before it shows.
    return dots.map((d) => {
      const far = Math.hypot(d.x - from.x, d.y - from.y) / reach;
      return { ...d, far, first: Math.max(0, Math.floor(now - far) + 1) };
    });
  }, [dots, from, reach, began]);

  // Six is the longest plan there is. A fixed number, because each pin is five hooks.
  const pins = [usePin(), usePin(), usePin(), usePin(), usePin(), usePin()];
  const stood = useRef<(string | null)[]>([]);
  useEffect(() => {
    pins.forEach((pin, i) => {
      const to = targets[i] ?? null;
      const spot = to && `${Math.round(to.x)},${Math.round(to.y)}`;
      if ((stood.current[i] ?? null) === spot) return;
      if (to) sendPin(pin, to, stood.current[i] == null);
      else pin.shown.value = glide(0, 200);
      stood.current[i] = spot;
    });
    // The pins themselves never change; where they should be does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets]);

  const shown = Math.min(pins.length, targets.length);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: look.colors.background }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: look.id === "daylight" ? "#F3F4F6" : look.tile }]} />
      <View style={{ position: "absolute", left: 0, top, width, height }}>
        <Svg width={width} height={height} style={{ position: "absolute" }}>
          <Streets width={width} height={height} />
        </Svg>
        <Sweep from={from} reach={reach} clock={clock} ink={ink} />
        <Sweep from={from} reach={reach} clock={clock} behind={0.5} ink={ink} />
        {sky.map((d, i) => (
          <Dot key={i} x={d.x} y={d.y} far={d.far} first={d.first} clock={clock} color={look.colors.text} />
        ))}
        {pins.slice(1, shown).map((p, i) => (
          <Leg key={i} a={pins[i]} b={p} ink={ink} />
        ))}
        {running && shown > 1 ? <Runner a={pins[0]} b={pins[1]} ink={ink} /> : null}
        {pins.slice(0, shown).map((p, i) => (
          <Pin key={i} at={p} n={i + 1} tone={tones[i % tones.length]} />
        ))}
        {names?.map((name, i) => {
          const at = targets[i];
          if (!at) return null;
          // Centred on its pin and never off the side; the higher one's above it, clear of the line.
          const long = Math.min(170, name.length * 9 * text + 10);
          const left = Math.min(width - 8 - long, Math.max(8, at.x - long / 2));
          const higher = targets.every((t, j) => j === i || !t || t.y > at.y);
          return (
            <Rise key={name} delay={300} style={{ position: "absolute", left, top: higher ? at.y - 17 - 18 * text : at.y + 16, width: long }}>
              <Body size={13} weight="700" center numberOfLines={1}>
                {name}
              </Body>
            </Rise>
          );
        })}
      </View>
    </View>
  );
}

/* ── What each stop is trying ─────────────────────────────────────────── */

export interface Option {
  id: string;
  name: string;
  sub: string;
  at: Pt | null;
}

/** How long a place stays before one of the rows moves on: longer when there are fewer rows to watch. */
const stayMs = (rows: number) => (rows < 2 ? 1300 : rows === 2 ? 1000 : 860);

/**
 * Which of its options each row is on. They change one row at a time, to something no other row is showing, whose pin
 * would not sit on another's. A row starts on what the stop is for ("Somewhere to eat") and does not come back to it.
 */
export function useTrying(rows: Option[][], on: boolean): number[] {
  const [at, setAt] = useState<number[]>([]);
  useEffect(() => {
    if (!on) return;
    const live = rows.map((r, i) => (r.length > 1 ? i : -1)).filter((i) => i >= 0);
    if (!live.length) return;
    let turn = 0;
    const step = () => {
      const row = live[turn++ % live.length];
      setAt((cur) => {
        const now = rows.map((r, i) => Math.min(cur[i] ?? 0, r.length - 1));
        const others = rows.map((r, i) => (i === row ? null : r[now[i]])).filter((o): o is Option => o != null);
        const last = rows[row].length - 1;
        let next = now[row];
        for (let k = 0; k < Math.min(6, last); k++) {
          next = (next % last) + 1;
          const o = rows[row][next];
          if (others.every((x) => x.id !== o.id && (!x.at || !o.at || Math.hypot(x.at.x - o.at.x, x.at.y - o.at.y) > 46))) break;
        }
        now[row] = next;
        return now;
      });
    };
    // The first ones come quickly, a pin after a pin; after that, one change at a time.
    const waits = live.map((_, i) => setTimeout(step, 250 + i * 340));
    let going: ReturnType<typeof setInterval> | undefined;
    waits.push(setTimeout(() => (going = setInterval(step, stayMs(live.length))), 250 + live.length * 340));
    return () => {
      waits.forEach(clearTimeout);
      if (going) clearInterval(going);
    };
  }, [rows, on]);
  return at;
}

/* ── The rows ─────────────────────────────────────────────────────────── */

/** The name and the line under it. */
function Words({ name, sub }: { name: string; sub: string }) {
  return (
    <>
      <Display size={18} weight="700" numberOfLines={1}>
        {name}
      </Display>
      <Body size={13} weight="500" tone="secondary" numberOfLines={1}>
        {sub || " "}
      </Body>
    </>
  );
}

/**
 * What there is room for, with the phone's own text setting, which enlarges a heading by a quarter at most. `letters` is
 * how many fit beside the turning arc.
 */
export function useRoom() {
  const { width, height, fontScale } = useWindowDimensions();
  const text = Math.max(1, fontScale || 1);
  return { width, height, text, timeW: Math.round(86 * Math.min(1.25, text)), letters: Math.floor((width - GUTTER * 2 - 30) / (7.2 * text)) };
}

/** One row: what it stands for on the left, and what it could be rolling by. */
export function BuildingStop({ option, mark }: { option: Option; mark: ReactNode }) {
  const look = useLook();
  const { timeW } = useRoom();
  return (
    <View style={{ borderRadius: 24, overflow: "hidden", backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge, paddingVertical: 13, paddingHorizontal: 15, flexDirection: "row", gap: 10, alignItems: "center" }}>
      <View style={{ width: timeW }}>{mark}</View>
      <View style={{ flex: 1 }}>
        <Roller show={option.id} size={<Words name="Osu" sub="Osu" />}>
          <Words name={option.name} sub={option.sub} />
        </Roller>
      </View>
    </View>
  );
}

/* ── What it is doing, and how far along ──────────────────────────────── */

/** A small turning arc. */
export function Turning({ size = 20 }: { size?: number }) {
  const look = useLook();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear, reduceMotion: NEVER }), -1, false, undefined, NEVER);
    return () => cancelAnimation(v);
  }, [v]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 360}deg` }] }));
  const r = size / 2 - 2;
  const around = 2 * Math.PI * r;
  return (
    <Animated.View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={look.tileEdge} strokeWidth={3} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={look.primary} strokeWidth={3} strokeLinecap="round" fill="none" strokeDasharray={`${around * 0.3} ${around}`} />
      </Svg>
    </Animated.View>
  );
}

/** How far along, in the questions' own woven stripes. An estimate from how long it usually takes: it slows as it goes, and never fills. */
function BuildProgress({ usual }: { usual: number }) {
  const look = useLook();
  const { width } = useWindowDimensions();
  const long = width - GUTTER * 2;
  const secs = useSharedValue(0);
  useEffect(() => {
    secs.value = withTiming(120, { duration: 120_000, easing: Easing.linear, reduceMotion: NEVER });
    return () => cancelAnimation(secs);
  }, [secs]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (0.95 * (1 - Math.exp((-1.6 * secs.value) / usual)) - 1) * long }] }), [long, usual]);
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: look.tile, overflow: "hidden" }}>
      <Animated.View style={[{ width: long, height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: look.colors.accent }, style]}>
        {look.band ? (
          <Svg width={long} height={8}>
            <Defs>
              <Pattern id="building" x="0" y="0" width="17" height="8" patternUnits="userSpaceOnUse">
                <Rect x="0" y="0" width="10" height="8" fill={KENTE.gold} />
                <Rect x="10" y="0" width="4" height="8" fill={KENTE.green} />
                <Rect x="14" y="0" width="3" height="8" fill={KENTE.red} />
              </Pattern>
            </Defs>
            <Rect x="0" y="0" width="100%" height="8" fill="url(#building)" />
          </Svg>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** The bar at the bottom while it is built: what is being done, and how far along. */
export function BuildStatus({ steps, usual, label }: { steps: BuildStep[]; usual: number; label: string }) {
  const [now, setNow] = useState(0);
  const count = steps.length;
  const times = steps.map((s) => s.at).join();
  useEffect(() => {
    const waits = times.split(",").map((t, i) => setTimeout(() => setNow((n) => Math.max(n, i)), Number(t) * 1000));
    return () => waits.forEach(clearTimeout);
  }, [times]);
  const say = steps[Math.min(now, count - 1)].say;
  return (
    <View style={{ minHeight: 58, justifyContent: "center", gap: 11 }} accessible accessibilityRole="progressbar" accessibilityLabel={`${label}. ${say}`} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Turning />
        <View style={{ flex: 1 }}>
          <Roller
            show={say}
            size={
              <Body size={15} weight="600" numberOfLines={1}>
                Osu
              </Body>
            }
          >
            <Body size={15} weight="600" numberOfLines={1}>
              {say}
            </Body>
          </Roller>
        </View>
      </View>
      <BuildProgress usual={usual} />
    </View>
  );
}
