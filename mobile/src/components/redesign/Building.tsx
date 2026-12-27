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
import { Symbol } from "../Symbol";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import { KENTE } from "../../lib/looks";
import { ROLE_SAYS, ROLE_TYPES, type Role, type Tries } from "../../lib/tries";
import { Body, Display } from "../look";
import { Streets } from "./DrawnRouteMap";

/*
 * The plan being built (owner, 27 Dec 2026: "redesign the loader when a plan is being built").
 *
 * It is the finished plan's own screen, not a page in front of it. The map searches: a ring goes out over real places
 * in their area and lights them up. Each stop's pin tries one place after another, its line following, while its row
 * rolls through the same names. When the plan arrives the pins go to the real stops, the rows fill with colour one by
 * one, and it is the plan (PlanReveal.tsx).
 *
 * Every movement here is a transform, an opacity or a height through Reanimated, the way the ring and the snow already
 * play on the owner's phone, and none of it rests under Reduce Motion: like the system's own spinner, the movement is
 * what says something is happening (3 Nov 2026).
 */

export type Pt = { x: number; y: number };
export type Tone = { bg: string; fg: string };

const NEVER = ReduceMotion.Never;
const OUT = Easing.out(Easing.cubic);
const glide = (to: number, duration: number, easing: WithTimingConfig["easing"] = Easing.inOut(Easing.cubic)) =>
  withTiming(to, { duration, easing, reduceMotion: NEVER });

/* ── Small movements ──────────────────────────────────────────────────── */

/** Its content, at a height that glides when the content changes, so what sits under it moves down rather than jumps. */
export function Ease({ children }: { children: ReactNode }) {
  const tall = useSharedValue(-1);
  const known = useRef(false);
  const style = useAnimatedStyle(() => (tall.value < 0 ? {} : { height: tall.value }));
  return (
    <Animated.View style={[{ overflow: "hidden" }, style]}>
      <View
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          tall.value = known.current ? glide(h, 280, OUT) : h;
          known.current = true;
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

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

/**
 * The map while the plan is built. It lies over the finished plan's map, on the same streets, and `leaving` lets that
 * one through. Pins stand at `targets`; a new spot for one makes it hop there.
 */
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
  leaving = false,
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
  leaving?: boolean;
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

  const gone = useSharedValue(0);
  useEffect(() => {
    if (leaving) gone.value = glide(1, 420);
  }, [leaving, gone]);
  const cover = useAnimatedStyle(() => ({ opacity: 1 - gone.value }));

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
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: look.colors.background }, cover]}
    >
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
    </Animated.View>
  );
}

/* ── What each stop is trying ─────────────────────────────────────────── */

export interface Option {
  id: string;
  name: string;
  sub: string;
  at: Pt | null;
}

/** What a stop says once it is settled. */
export interface Face {
  time: string;
  name: string;
  sub: string;
  cost: string | null;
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

/**
 * Fits places to the panel at one scale, so an area keeps its real shape. The odd one far off is left out rather than
 * squashing the rest into a corner; `on` says where anywhere else would be. Null with too few to make a map of.
 */
export function fitPlaces<T extends { lat: number | null; lng: number | null }>(list: T[], w: number, h: number): { spots: (Pt & { place: T })[]; on: (p: { lat: number; lng: number }) => Pt } | null {
  const known = list.filter((p) => p.lat != null && p.lng != null);
  if (known.length < 4) return null;
  const spread = (f: (p: T) => number) => {
    const s = known.map(f).sort((a, b) => a - b);
    const at = (q: number) => s[Math.round(q * (s.length - 1))];
    return { mid: (at(0.05) + at(0.95)) / 2, span: Math.max(at(0.95) - at(0.05), 0.004) };
  };
  const lat = spread((p) => Number(p.lat));
  const lng = spread((p) => Number(p.lng));
  // One each, never `const [a, b] = [36, 40]`: the release build folds `a * 2` of that to 0 / 0 (27 Dec 2026).
  const padX = 36;
  const padTop = 40;
  const padBottom = 30;
  const scale = Math.min((w - padX * 2) / lng.span, (h - padTop - padBottom) / lat.span);
  const on = (p: { lat: number; lng: number }): Pt => ({ x: w / 2 + (p.lng - lng.mid) * scale, y: (h + padTop - padBottom) / 2 - (p.lat - lat.mid) * scale });
  const spots = known
    .map((place) => ({ place, ...on({ lat: Number(place.lat), lng: Number(place.lng) }) }))
    .filter((p) => p.x > 18 && p.x < w - 18 && p.y > 22 && p.y < h - 18);
  return { spots, on };
}

/** Spots that only look like places, for a phone that could not read the real ones: a sunflower's seeds, spread out. */
function madeUp(w: number, h: number): Pt[] {
  return Array.from({ length: 20 }, (_, i) => {
    const r = Math.sqrt((i + 0.6) / 20);
    const a = i * 2.39996;
    return { x: w / 2 + Math.cos(a) * r * (w / 2 - 40), y: h / 2 + 6 + Math.sin(a) * r * (h / 2 - 34) };
  });
}

/**
 * What each row may roll through, the map's dots, and where the film or event they picked is. Null tries are still
 * being read: each row then says only what it is for. Two rows of one kind never share a name.
 */
export function layOut(roles: Role[], tries: Tries | null, where: string, w: number, h: number): { rows: Option[][]; dots: Pt[]; pickedAt: Pt | null } {
  const opening = roles.map((r): Option => ({ id: r, name: ROLE_SAYS[r][0], sub: where, at: null }));
  if (!tries) return { rows: opening.map((o) => [o]), dots: [], pickedAt: null };

  const { picked } = tries;
  const map = fitPlaces(tries.places, w, h);
  const spots = map ? map.spots.sort(() => Math.random() - 0.5) : [];
  if (!map || spots.length < 4) {
    const seeds = madeUp(w, h);
    return {
      rows: roles.map((r, i) => [opening[i], ...ROLE_SAYS[r].slice(1).map((name, k): Option => ({ id: `${r}${k}`, name, sub: where, at: seeds[(i * 7 + k * 3) % seeds.length] }))]),
      dots: seeds,
      pickedAt: picked ? seeds[0] : null,
    };
  }

  // What they picked always has its pin: at the edge, on its side of the map, when it is further off than the rest.
  const its = picked?.lat != null && picked.lng != null ? map.on({ lat: Number(picked.lat), lng: Number(picked.lng) }) : null;
  const pickedAt = its ? { x: Math.min(w - 30, Math.max(30, its.x)), y: Math.min(h - 28, Math.max(34, its.y)) } : null;

  const used = new Set<string>();
  const rows = roles.map((r, i) => {
    const same = roles.map((x, j) => (x === r ? j : -1)).filter((j) => j >= 0);
    const mine = spots.filter((s) => ROLE_TYPES[r].includes(s.place.type)).filter((_, k) => k % same.length === same.indexOf(i));
    return mine.slice(0, 14);
  });
  rows.forEach((r) => r.forEach((s) => used.add(s.place.id)));
  return {
    rows: rows.map((mine, i) => {
      // Too few of its kind here: others fill in, as they may in the plan. A spa is only ever a spa.
      const extra = mine.length < 3 && roles[i] !== "spa" ? spots.filter((s) => !used.has(s.place.id)).slice(i * 5, i * 5 + 5) : [];
      return [opening[i], ...[...mine, ...extra].map((s): Option => ({ id: s.place.id, name: s.place.name, sub: s.place.sub, at: { x: s.x, y: s.y } }))];
    }),
    dots: [...rows.flat(), ...spots.filter((s) => !used.has(s.place.id))].slice(0, 30).map(({ x, y }) => ({ x, y })),
    pickedAt,
  };
}

/* ── The rows ─────────────────────────────────────────────────────────── */

/** The name and the line under it, as the finished plan writes them. */
function Words({ name, sub, color, lines = 1 }: { name: string; sub: string; color?: string; lines?: number }) {
  return (
    <>
      <Display size={18} weight="700" color={color} numberOfLines={lines}>
        {name}
      </Display>
      <Body size={13} weight="500" color={color} tone="secondary" style={color ? { opacity: 0.85 } : undefined} numberOfLines={1}>
        {sub || " "}
      </Body>
    </>
  );
}

/**
 * What there is room for, with the phone's own text setting: `big` is how much it enlarges a heading (never more than a
 * quarter) and `text` everything else. A time gets a column that holds "12:00pm" on one line in every look: at 74, half
 * the day's times broke in two (measured 27 Dec 2026). `letters` is how many fit beside the turning arc.
 */
export function useRoom() {
  const { width, height, fontScale } = useWindowDimensions();
  const text = Math.max(1, fontScale || 1);
  const big = Math.min(1.25, text);
  return { width, height, big, text, timeW: Math.round(86 * big), narrow: width / text < 380, letters: Math.floor((width - GUTTER * 2 - 30) / (7.2 * text)) };
}

/** The first of these that fits on the line; the last when none does. */
export const fits = (letters: number, ...says: string[]) => says.find((s) => s.length <= letters) ?? says[says.length - 1];

/** How a stop's block is laid out, here and in the finished plan. */
export const BLOCK: ViewStyle = { paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", gap: 10, alignItems: "center" };

/** What a settled stop says. The finished plan uses it too, so nothing shifts when one becomes the other. */
export function StopFace({ face, color }: { face: Face; color: string }) {
  const { timeW, narrow } = useRoom();
  const cost = face.cost ? (
    <Body size={13} weight="700" color={color}>
      {face.cost}
    </Body>
  ) : null;
  return (
    <>
      <View style={{ width: timeW }}>
        <Display size={20} weight="800" color={color}>
          {face.time}
        </Display>
        {/* On a narrow phone the price goes under the time, so the name has the rest of the line. */}
        {narrow ? cost : null}
      </View>
      <View style={{ flex: 1 }}>
        <Words name={face.name} sub={face.sub} color={color} lines={2} />
      </View>
      {narrow ? null : cost}
    </>
  );
}

/**
 * One stop. While it is being tried it is a plain tile with its pin's number, the name rolling in step with the pin on
 * the map. Settled, its colour runs across it, over the last place it tried, and it says what the plan says, in the
 * same place and size as the finished plan's own block.
 */
export function BuildingStop({ n, tone, option, face, mark }: { n: number; tone: Tone; option: Option; face: Face | null; mark?: ReactNode }) {
  const look = useLook();
  const { width, timeW } = useRoom();
  const run = useSharedValue(0);
  const settled = Boolean(face);
  // Settled from the start: a film or an event they picked, which never tried anywhere.
  const [given] = useState(settled);
  useEffect(() => {
    run.value = glide(settled ? 1 : 0, 380, OUT);
  }, [settled, run]);
  const colour = useAnimatedStyle(() => ({ transform: [{ translateX: (run.value - 1) * width }] }), [width]);
  const edge = useAnimatedStyle(() => ({ opacity: 1 - run.value }));

  const trying = (
    <View style={BLOCK}>
      <View style={{ width: timeW }}>
        {mark ?? (
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: tone.bg,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: look.id === "daylight" && tone.bg === look.third ? 1 : 0,
              borderColor: look.colors.borderStrong,
            }}
          >
            <Body size={13} weight="700" color={tone.fg}>
              {String(n)}
            </Body>
          </View>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Roller show={option.id} size={<Words name="Osu" sub="Osu" />}>
          <Words name={option.name} sub={option.sub} />
        </Roller>
      </View>
    </View>
  );

  return (
    <View style={{ borderRadius: 24, overflow: "hidden", backgroundColor: look.tile }}>
      {face && !given ? <View style={{ position: "absolute", left: 0, right: 0, top: 0 }}>{trying}</View> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: tone.bg }, colour]} />
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 24, borderWidth: 1, borderColor: look.tileEdge }, edge]} />
      <Ease>
        {face ? (
          <Rise key={`${face.time}${face.name}`} delay={90} style={BLOCK}>
            <StopFace face={face} color={tone.fg} />
          </Rise>
        ) : (
          trying
        )}
      </Ease>
    </View>
  );
}

/** The ride between two stops: a blank until both ends of it are settled. */
export function BuildingHop({ says }: { says: string | null }) {
  const look = useLook();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16 }}>
      <Symbol name="car.fill" size={13} color={says ? look.colors.textSecondary : look.tileEdge} />
      {says ? (
        <Rise>
          <Body size={12} weight="600" tone="secondary">
            {says}
          </Body>
        </Rise>
      ) : (
        <View style={{ justifyContent: "center" }}>
          <Body size={12} weight="600" style={{ opacity: 0 }}>
            Osu
          </Body>
          <View style={{ position: "absolute", width: 96, height: 6, borderRadius: 3, backgroundColor: look.tileEdge }} />
        </View>
      )}
    </View>
  );
}

/* ── What it is doing, and how far along ──────────────────────────────── */

/** A small turning arc. */
function Turning({ size = 20 }: { size?: number }) {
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

/**
 * How far along, in the questions' own woven stripes. An estimate from how long plans take (half the stops are chosen
 * by about ten seconds, the rest of the work takes five to ten more): it slows as it goes and never fills until the
 * plan is here.
 */
function BuildProgress({ usual, done }: { usual: number; done: boolean }) {
  const look = useLook();
  const { width } = useWindowDimensions();
  const long = width - GUTTER * 2;
  const secs = useSharedValue(0);
  const end = useSharedValue(0);
  useEffect(() => {
    secs.value = withTiming(120, { duration: 120_000, easing: Easing.linear, reduceMotion: NEVER });
    return () => cancelAnimation(secs);
  }, [secs]);
  useEffect(() => {
    if (done) end.value = glide(1, 240, OUT);
  }, [done, end]);
  const style = useAnimatedStyle(() => {
    const p = 0.95 * (1 - Math.exp((-1.6 * secs.value) / usual));
    return { transform: [{ translateX: (p + (1 - p) * end.value - 1) * long }] };
  }, [long, usual]);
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

/** What the planner does, in its own order, and how many seconds in it is usually doing it. */
export type BuildStep = { at: number; say: string };

/** The bar at the bottom while it is built: what is being done, and how far along. As tall as the buttons that replace it. */
export function BuildStatus({ steps, usual, done, label }: { steps: BuildStep[]; usual: number; done: boolean; label: string }) {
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
      <BuildProgress usual={usual} done={done} />
    </View>
  );
}
