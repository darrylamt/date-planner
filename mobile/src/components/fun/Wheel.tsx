import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { runOnJS, useAnimatedStyle, useFrameCallback, useSharedValue, type FrameInfo } from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { Text } from "../Text";
import { useLook } from "../../lib/appearance";
import { KENTE } from "../../lib/looks";
import { MIN_FLICK, atRest, copyOf, flickOff, flickSpeed, follow, pushOff, reach, repeats, segmentAt, still, turn, type Spin } from "./wheelPhysics";

/**
 * The wheel in Who pays and Where next (rebuilt 26 Dec 2026: "its still very
 * bad"). Flick it either way, or tap it, and it turns as a wheel does: pegs
 * round the rim knock the pointer aside one by one, each with a tick in the
 * hand, until there is one it cannot climb (wheelPhysics.ts). Nothing is
 * picked beforehand. Where it stops is the answer.
 *
 * It always turns in full, Reduce Motion or not. That setting is for motion
 * nobody asked for, and the turning is what they came for: with it on, the
 * last two wheels jumped to the answer or gave one quick turn.
 *
 * The turning runs on the UI thread, one step a frame, and only while
 * something moves. The finger is read on the JS side, the way the area map
 * reads it (Questions2.tsx), and handed over as orders.
 */
export interface WheelHandle {
  /** Spins it, unless it is already going. */
  spin: () => void;
}

interface Props {
  /** Two or more. Few names go round more than once, everybody the same number of times. */
  labels: string[];
  size?: number;
  disabled?: boolean;
  /** Off it goes, by a tap, a flick or `spin`. */
  onStart?: () => void;
  /** It has stopped on this one of `labels`. */
  onLand: (index: number) => void;
  /** Pushed too gently to count. */
  onNudge?: () => void;
  /** A finger is on it or has left it: hold the page still meanwhile, or a flick scrolls. */
  onTouch?: (down: boolean) => void;
}

/** The rim the pegs stand on, the pegs, and the room above for the pointer. */
const RIM = 16;
const PEG = 4.5;
const HEAD = 27;
/** Where the pointer hangs from, down from the top, and half its width there. */
const PIVOT = 11;
const WIDE = 9;

const REST = 0;
const HELD = 1;
const COASTING = 2;
const SPINNING = 3;

/** About how wide a name is in the app's bold, per point of its size, and a touch over: letter widths read from the font. */
function breadth(name: string): number {
  let w = 0;
  for (const ch of name) w += /[mwMW@]/.test(ch) ? 0.9 : /[ijlI.,'’|!/ ()-]/.test(ch) ? 0.28 : /[ftr]/.test(ch) ? 0.39 : /[A-Z&]/.test(ch) ? 0.74 : 0.58;
  return w;
}

/** The wider line when a name is broken over two as evenly as its words allow. */
function halves(name: string): number {
  const words = name.replace(/-/g, "- ").split(" ").filter(Boolean);
  let best = breadth(name);
  for (let i = 1; i < words.length; i += 1) best = Math.min(best, Math.max(breadth(words.slice(0, i).join(" ")), breadth(words.slice(i).join(" "))));
  return best;
}

type Order = { id: number; kind: "none" | "hold" | "drop" | "flick" | "push"; amount: number; luck: number; air: number };

export const Wheel = forwardRef<WheelHandle, Props>(function Wheel({ labels, size = 300, disabled, onStart, onLand, onNudge, onTouch }, ref) {
  const look = useLook();
  const names = labels.length;
  const count = names * repeats(names);
  const seg = 360 / count;
  const R = size / 2;

  /* ── Turning ─────────────────────────────────────────────────────────── */

  const state = useSharedValue<Spin>(atRest(seg));
  const mode = useSharedValue(REST);
  const order = useSharedValue<Order>({ id: 0, kind: "none", amount: 0, luck: 0, air: 0 });
  /** The order being carried out, so an old spin's end is not taken for a new one's. */
  const doing = useSharedValue(0);
  const heldFrom = useSharedValue(0);
  const heldBy = useSharedValue(0);
  const ticked = useSharedValue(0);

  const latest = useRef(0);
  const busy = useRef(false);
  const [landed, setLanded] = useState<number | null>(null);
  const landing = useRef(onLand);
  useEffect(() => {
    landing.current = onLand;
  });

  const tick = useCallback((speed: number) => {
    // A flutter while it flies, and a knock for each of the last few, when every peg might be the one.
    void (speed > 400 ? Haptics.selectionAsync() : Haptics.impactAsync(speed > 130 ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium));
  }, []);

  const running = useRef<{ setActive: (on: boolean) => void } | null>(null);
  const stopped = useCallback(
    (id: number, at: number) => {
      if (id !== latest.current) return;
      running.current?.setActive(false);
      if (at < 0) return;
      busy.current = false;
      setLanded(at);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      landing.current(at % names);
    },
    [names]
  );

  const onFrame = useCallback(
    (frame: FrameInfo) => {
      "worklet";
      // A dropped frame is caught up on, but not a phone put away and taken out again.
      const dt = Math.min(0.05, (frame.timeSincePreviousFrame ?? 16) / 1000);
      const s = copyOf(state.value);
      const o = order.value;
      if (o.kind !== "none") {
        if (o.kind === "hold") {
          if (mode.value !== HELD) heldFrom.value = s.angle;
          heldBy.value = o.amount;
          mode.value = HELD;
        } else if (o.kind === "push") {
          pushOff(s, o.luck, o.air);
          mode.value = SPINNING;
        } else if (o.kind === "flick") {
          flickOff(s, o.amount, o.luck, o.air);
          mode.value = SPINNING;
        } else {
          s.speed = o.amount;
          mode.value = COASTING;
        }
        doing.value = o.id;
        order.value = { id: 0, kind: "none", amount: 0, luck: 0, air: 0 };
      }
      if (mode.value === REST) return;
      const pegs = mode.value === HELD ? follow(s, heldFrom.value + heldBy.value, dt, seg) : turn(s, dt, seg);
      state.value = s;
      // No more than the hand can tell apart.
      if (pegs > 0 && frame.timestamp - ticked.value > 45) {
        ticked.value = frame.timestamp;
        runOnJS(tick)(Math.abs(s.speed));
      }
      if (mode.value !== HELD && still(s, seg)) {
        const spun = mode.value === SPINNING;
        mode.value = REST;
        runOnJS(stopped)(doing.value, spun ? segmentAt(s.passed, count) : -1);
      }
    },
    [seg, count, tick, stopped, state, mode, order, doing, heldFrom, heldBy, ticked]
  );
  const frame = useFrameCallback(onFrame, false);
  useEffect(() => {
    running.current = frame;
  }, [frame]);

  function give(kind: Order["kind"], amount: number) {
    latest.current += 1;
    order.value = { id: latest.current, kind, amount, luck: Math.random(), air: Math.random() };
    if (!frame.isActive) frame.setActive(true);
  }

  // More or fewer names is a different wheel: still, and nobody's yet.
  useEffect(() => {
    latest.current += 1;
    busy.current = false;
    mode.value = REST;
    state.value = atRest(seg);
  }, [seg, mode, state]);
  const who = labels.join("\n");
  useEffect(() => setLanded(null), [who]);

  function start() {
    busy.current = true;
    setLanded(null);
    onStart?.();
  }

  function spin() {
    if (busy.current || disabled || names < 2) return;
    start();
    give("push", 0);
  }
  useImperativeHandle(ref, () => ({ spin }));

  /* ── The finger ──────────────────────────────────────────────────────── */

  const hand = useRef({ on: false, last: null as number | null, turned: 0, since: 0, trail: [] as { t: number; turned: number }[] });
  /** Where a finger is round the wheel, in degrees. None near the middle, where a small slip is half a turn. */
  const bearing = (x: number, y: number) => (Math.hypot(x - R, y - R) < R * 0.2 ? null : (Math.atan2(y - R, x - R) * 180) / Math.PI);
  /**
   * How fast the finger was turning it over the last tenth of a second.
   * Measured here as well as asked of the gesture, because the wheel stands
   * or falls by it: the browser's gestures report speed in other units, and
   * a flick there only nudged it.
   */
  const pace = () => {
    const now = Date.now();
    const recent = hand.current.trail.filter((p) => now - p.t < 110);
    const [a, b] = [recent[0], recent[recent.length - 1]];
    return !a || b.t - a.t < 8 ? 0 : ((b.turned - a.turned) / (b.t - a.t)) * 1000;
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(4)
    .maxPointers(1)
    .onBegin(() => onTouch?.(true))
    .onStart((e) => {
      if (busy.current || disabled || names < 2) return;
      hand.current = { on: true, last: bearing(e.x, e.y), turned: 0, since: Date.now(), trail: [{ t: Date.now(), turned: 0 }] };
      setLanded(null);
      give("hold", 0);
    })
    .onUpdate((e) => {
      const h = hand.current;
      if (!h.on) return;
      const now = bearing(e.x, e.y);
      if (now !== null && h.last !== null) h.turned += ((((now - h.last) % 360) + 540) % 360) - 180;
      h.last = now;
      h.trail = [...h.trail.slice(-11), { t: Date.now(), turned: h.turned }];
      give("hold", h.turned);
    })
    .onEnd((e, whole) => {
      const h = hand.current;
      if (!h.on) return;
      h.on = false;
      const [told, seen] = whole ? [flickSpeed(e.x - R, e.y - R, e.velocityX, e.velocityY, R), pace()] : [0, 0];
      const speed = Math.abs(told) > Math.abs(seen) ? told : seen;
      // A tap that slipped a little is still a tap.
      if (whole && Date.now() - h.since < 250 && Math.hypot(e.translationX, e.translationY) < 12) spin();
      else if (Math.abs(speed) >= MIN_FLICK) {
        start();
        give("flick", speed);
      } else {
        give("drop", speed);
        onNudge?.();
      }
    })
    .onFinalize(() => {
      if (hand.current.on) {
        hand.current.on = false;
        give("drop", 0);
      }
      onTouch?.(false);
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((_, whole) => {
      if (whole) spin();
    });

  /* ── Drawing ─────────────────────────────────────────────────────────── */

  // The look's colours, each once, with what reads on it.
  const palette = useMemo(() => {
    const all =
      look.id === "kente"
        ? [
            { bg: KENTE.gold as string, fg: KENTE.black as string },
            { bg: KENTE.green, fg: KENTE.cream },
            { bg: KENTE.red, fg: KENTE.cream },
            { bg: KENTE.cream, fg: KENTE.black },
          ]
        : [
            { bg: look.primary, fg: look.onPrimary },
            { bg: look.second, fg: look.onSecond },
            { bg: look.third, fg: look.onThird },
            { bg: look.colors.accent, fg: look.colors.textOnBrand },
          ];
    return all.filter((p, i) => all.findIndex((q) => q.bg === p.bg) === i);
  }, [look]);
  /** One colour a name, all the way round, and never the same colour side by side: the last of an odd lot takes the next one on. */
  const colourOf = (name: number) => palette[names % palette.length === 1 && name === names - 1 ? 1 : name % palette.length];

  const rimColour = look.colors.borderStrong;
  const inside = R - RIM;
  const hub = R * 0.23;

  const { slices, pegs } = useMemo(() => {
    const at = (deg: number, r: number) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return { x: R + r * Math.cos(a), y: R + r * Math.sin(a) };
    };
    return {
      slices: Array.from({ length: count }, (_, i) => {
        const a = at(i * seg, inside);
        const b = at((i + 1) * seg, inside);
        return `M${R} ${R} L${a.x} ${a.y} A${inside} ${inside} 0 0 1 ${b.x} ${b.y} Z`;
      }),
      pegs: Array.from({ length: count }, (_, i) => at(i * seg, R - RIM / 2)),
    };
  }, [R, count, seg, inside]);

  // The pointer is as long as it has to be: it slips off a peg just as the wheel says it does.
  const deep = HEAD + RIM / 2 - PIVOT;
  const pegR = R - RIM / 2;
  const h = (reach(seg) * Math.PI) / 180;
  const long = Math.hypot(deep, 2 * h * pegR);
  const thin = Math.max(3, h * pegR - PEG);
  const box = long + WIDE;

  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${state.value.angle}deg` }] }));
  const flapping = useAnimatedStyle(() => ({ transform: [{ rotate: `${-Math.atan((((state.value.tip * Math.PI) / 180) * pegR) / deep)}rad` }] }));

  // Names run out along the radius to the rim, where there is the most room.
  const inner = hub + 12;
  const room = inside - 10 - inner;
  const across = 2 * (inner + room * 0.3) * Math.sin((seg * Math.PI) / 360);
  const setting = (label: string) => {
    const one = Math.min(18, across * 0.6, room / breadth(label));
    // Long: over two lines, when that is bigger and the slice is wide enough for them.
    const two = Math.min(14.5, across * 0.36, room / halves(label));
    return one >= 12.5 || one >= two ? { fontSize: Math.max(9, one), lines: 1 } : { fontSize: Math.max(9, two), lines: 2 };
  };

  return (
    <View
      style={{ width: size, height: size + HEAD }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`The wheel, with ${labels.join(", ")} on it`}
      accessibilityHint="Spins the wheel"
      accessibilityState={{ disabled: Boolean(disabled) }}
      onAccessibilityTap={spin}
    >
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View style={{ position: "absolute", top: HEAD, width: size, height: size }}>
          <Animated.View pointerEvents="none" style={[{ width: size, height: size }, turning]}>
            <Svg width={size} height={size}>
              <Circle cx={R} cy={R} r={R} fill={rimColour} />
              {/* The page shows through the slices that lost, so the one that did not stands out in every look. */}
              <Circle cx={R} cy={R} r={inside} fill={look.colors.background} />
              {slices.map((d, i) => (
                <Path key={i} d={d} fill={colourOf(i % names).bg} opacity={landed === null || landed === i ? 1 : 0.28} stroke={rimColour} strokeWidth={1.5} strokeLinejoin="round" />
              ))}
              {pegs.map((p, i) => (
                <Circle key={i} cx={p.x} cy={p.y} r={PEG} fill={look.colors.text} />
              ))}
            </Svg>
            {slices.map((_, i) => {
              const label = labels[i % names];
              const { fontSize, lines } = setting(label);
              return (
                <View
                  key={i}
                  style={{ position: "absolute", width: size, height: size, justifyContent: "center", transform: [{ rotate: `${(i + 0.5) * seg - 90}deg` }], opacity: landed === null || landed === i ? 1 : 0.35 }}
                >
                  <Text
                    weight="700"
                    allowFontScaling={false}
                    numberOfLines={lines}
                    style={{ marginLeft: R + inner, width: room, textAlign: "right", fontSize, lineHeight: fontSize * 1.18, letterSpacing: 0, color: colourOf(i % names).fg }}
                  >
                    {label}
                  </Text>
                </View>
              );
            })}
          </Animated.View>

          {/* Light across the top, which stays put while the wheel goes round, and the hub. */}
          <Svg width={size} height={size} style={{ position: "absolute" }} pointerEvents="none">
            <Defs>
              <RadialGradient id="wheel-light" cx="35%" cy="25%" r="75%">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={R} cy={R} r={inside} fill="url(#wheel-light)" />
            <Circle cx={R} cy={R} r={hub + 5} fill={rimColour} />
            <Circle cx={R} cy={R} r={hub} fill={look.primary} />
          </Svg>
          <View pointerEvents="none" style={{ position: "absolute", width: size, height: size, alignItems: "center", justifyContent: "center" }}>
            <Text weight="800" allowFontScaling={false} style={{ fontSize: 15, lineHeight: 19, letterSpacing: 0.4, color: look.onPrimary }}>
              {landed === null ? "SPIN" : "AGAIN"}
            </Text>
          </View>
        </View>
      </GestureDetector>

      {/* The pointer. It hangs from the middle of its box, so turning the box swings it. */}
      <Animated.View pointerEvents="none" style={[{ position: "absolute", top: PIVOT - box, left: R - box, width: box * 2, height: box * 2 }, flapping]}>
        <Svg width={box * 2} height={box * 2}>
          <Path
            d={`M${box - WIDE} ${box} L${box - thin} ${box + deep} Q${box} ${box + long + (long - deep)} ${box + thin} ${box + deep} L${box + WIDE} ${box} A${WIDE} ${WIDE} 0 0 0 ${box - WIDE} ${box} Z`}
            fill={look.scheme === "dark" ? look.colors.text : look.colors.accent}
            stroke={look.colors.background}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle cx={box} cy={box} r={3.5} fill={look.colors.background} />
        </Svg>
      </Animated.View>
    </View>
  );
});
