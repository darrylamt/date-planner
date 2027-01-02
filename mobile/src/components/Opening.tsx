import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, View, useColorScheme, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import Animated, { runOnJS, useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue, type FrameInfo } from "react-native-reanimated";
import Svg, { Ellipse, Path } from "react-native-svg";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useAppearance } from "../lib/appearance";
import { BAR, BAR_BOX, DOT, DOT_BOX, HOLE, LETTER_R, LETTER_R_BOX, LETTER_U, LETTER_U_BOX, MARK_IN_NAME, NAME, PIN, PIN_BOX, PIN_TIP } from "../lib/brandPaths";
import { reportCrash } from "../lib/crashReport";
import type { LookId } from "../lib/looks";
import {
  BOW_FROM,
  BOW_TO,
  WAVE_FROM,
  WAVE_TO,
  WHEN,
  aboutZero,
  barAt,
  dotAt,
  enterAt,
  floodAt,
  letterAt,
  markAt,
  pinAt,
  ringAt,
  roomFor,
  runAt,
  shapeAt,
  type Pose,
  type Room,
} from "../lib/opening";

/*
 * What is seen while the app opens (owner, 2 Jan 2027): the whole name, moving,
 * played to its end before the app is. Where everything is at each moment is in
 * lib/opening.ts, and this draws it.
 *
 * It starts on exactly the picture that the phone has up already, so nothing is
 * seen to change hands, and the app is mounted and loading behind it all along.
 * Like the plan being built, it does not rest under Reduce Motion: it runs on
 * the frame clock, and a frame that comes late holds it up rather than skipping
 * any of it.
 *
 * It is laid out twice. What moves is on top, piece by piece. Under it, drawn
 * from the start so that it is ready, is the finished name large enough to go
 * through, and the colour round it in four sheets that part. They meet behind
 * the pin, which is what makes the hole in it a way in.
 */

/** The phone's own picture, in each of its two settings (app.json, brand-assets.ts). */
const PHONE = { light: { ground: "#FFFFFF", mark: "#C91749" }, dark: { ground: "#000000", mark: "#FF5B8A" } } as const;

/**
 * The two colours that go out ahead of the one it all stands on, that one, the
 * name, and the phone's clock over it. Kente's are Ghana's: red, green and
 * gold, with the D in black. Night's name is its amber: white would go off like
 * a flash in the dark on the way in.
 */
const COLOURS: Record<LookId, { first: string; second: string; field: string; name: string; clock: "light" | "dark" }> = {
  kente: { first: "#C8372D", second: "#1F7A4D", field: "#F2C14E", name: "#12100C", clock: "dark" },
  night: { first: "#8B5CF6", second: "#5F3FB5", field: "#3A2372", name: "#FFB547", clock: "light" },
  daylight: { first: "#FF9DB5", second: "#F4547C", field: "#E11D48", name: "#FFFFFF", clock: "light" },
};

/** The most one frame may move it on by. */
const LONGEST_FRAME = 34;
/** The first page is laid out behind the phone's picture first, so that it does not get in the way of the start. */
const SETTLE = 250;
/** However it goes, the app is not kept from anybody for longer than this. */
const LATEST = 12_000;
/** How much larger the finished name is drawn than it is first seen, and the pin again, which comes closest. */
const NAME_LARGER = 2;
const PIN_LARGER = 4;
/** Half the side of the square that the four sheets leave, in the name's units: wider than the hole, and hidden by the pin round it. */
const GAP = 74;
const PLUG = 62;
/** How far past the edges of the screen the sheets go, in points: a screen is not always a whole number of them across. */
const OVER = 3;
const RING_X = 190;
const RING_Y = 56;

type Box = { x0: number; y0: number; x1: number; y1: number };
/** Round the D and its wave all the way through, with the little it goes too far. */
const MARK_BOX: Box = { x0: -10, y0: -10, x1: 900, y1: 460 };
const RING_BOX: Box = { x0: PIN_TIP.x - RING_X - 4, y0: PIN_TIP.y - RING_Y - 4, x1: PIN_TIP.x + RING_X + 4, y1: PIN_TIP.y + RING_Y + 4 };

const AnimatedPath = Animated.createAnimatedComponent(Path);

const MARK_FIRST = shapeAt(BOW_FROM, BOW_TO, 0) + shapeAt(WAVE_FROM, WAVE_TO, 0);
const NAME_LAST = shapeAt(BOW_FROM, BOW_TO, 1) + shapeAt(WAVE_FROM, WAVE_TO, 1) + LETTER_U + LETTER_R + BAR + DOT;

/** A piece's view at rest, with a little room round it, and how far its middle is from the piece's own zero. */
function spot(box: Box, zero: { x: number; y: number }, room: Room, larger = 1) {
  const k = room.u * larger;
  const edge = 3 / k;
  const b = { x0: box.x0 - edge, y0: box.y0 - edge, x1: box.x1 + edge, y1: box.y1 + edge };
  return {
    left: room.ox + b.x0 * room.u,
    top: room.oy + b.y0 * room.u,
    width: (b.x1 - b.x0) * k,
    height: (b.y1 - b.y0) * k,
    viewBox: `${b.x0} ${b.y0} ${b.x1 - b.x0} ${b.y1 - b.y0}`,
    vx: ((b.x0 + b.x1) / 2 - zero.x) * k,
    vy: ((b.y0 + b.y1) / 2 - zero.y) * k,
  };
}
type Spot = ReturnType<typeof spot>;

/** A piece where its pose says. All of the way by moving it: a place in the layout is rounded to whole pixels, and would show when the finished name takes over. */
function placed(pose: Pose, at: { left: number; top: number; vx: number; vy: number }) {
  "worklet";
  const to = aboutZero(pose, at.vx, at.vy);
  return { opacity: pose.show, transform: [{ translateX: at.left + to.x }, { translateY: at.top + to.y }, { rotate: `${pose.turn}deg` }, { scaleX: pose.sx }, { scaleY: pose.sy }] };
}

/** One that is put somewhere on the screen rather than moved from where it belongs: its zero goes to x, y. */
function centred(x: number, y: number, k: number, at: { width: number; height: number; vx: number; vy: number }) {
  "worklet";
  return [{ translateX: x + at.vx * k - at.width / 2 }, { translateY: y + at.vy * k - at.height / 2 }, { scale: k }];
}

function Shape({ at, d, fill }: { at: Spot; d: string; fill: string }) {
  return (
    <Svg width={at.width} height={at.height} viewBox={at.viewBox}>
      <Path d={d} fill={fill} fillRule="evenodd" />
    </Svg>
  );
}

const held = (at: Spot) => ({ position: "absolute" as const, left: at.left, top: at.top, width: at.width, height: at.height });
const loose = (at: Spot) => ({ position: "absolute" as const, left: 0, top: 0, width: at.width, height: at.height });

interface OpeningProps {
  /** Nothing newer is about to start instead (freshUpdate.ts). */
  ready: boolean;
  /** It has played, and the app is in front of them. */
  onOpen: () => void;
}

/** Should any of it fail to draw, the app opens without it: nobody can be left here. */
class Without extends Component<{ onOpen: () => void; children: ReactNode }, { it: boolean }> {
  state = { it: false };
  static getDerivedStateFromError() {
    return { it: true };
  }
  componentDidCatch(error: Error) {
    void SplashScreen.hideAsync().catch(() => undefined);
    void reportCrash(error, "opening");
    this.props.onOpen();
  }
  render() {
    return this.state.it ? null : this.props.children;
  }
}

export function Opening(props: OpeningProps) {
  return (
    <Without onOpen={props.onOpen}>
      <Name {...props} />
    </Without>
  );
}

function Name({ ready, onOpen }: OpeningProps) {
  const { look, ready: dressed } = useAppearance();
  const phone = PHONE[useColorScheme() === "dark" ? "dark" : "light"];
  const { first, second, field, name, clock: hands } = COLOURS[look.id];
  // The screen as it is given, which some Androids say is shorter than it is: the phone's picture is in the middle of all of it.
  const said = useWindowDimensions();
  const [given, setGiven] = useState<{ width: number; height: number } | null>(null);
  const { width, height } = given ?? said;
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const now = e.nativeEvent.layout;
    setGiven((was) => (was && was.width === now.width && was.height === now.height ? was : { width: now.width, height: now.height }));
  }, []);

  const room = useMemo(() => roomFor(width, height), [width, height]);
  const at = useMemo(
    () => ({
      mark: spot(MARK_BOX, MARK_IN_NAME, room, room.big),
      u: spot(LETTER_U_BOX, { x: (LETTER_U_BOX.x0 + LETTER_U_BOX.x1) / 2, y: LETTER_U_BOX.y1 }, room),
      // The foot of the "r" is under its stem, not under the middle of it.
      r: spot(LETTER_R_BOX, { x: LETTER_R_BOX.x0 + 40, y: LETTER_R_BOX.y1 }, room),
      pin: spot(PIN_BOX, PIN_TIP, room),
      ring: spot(RING_BOX, PIN_TIP, room),
      dot: spot(DOT_BOX, { x: (DOT_BOX.x0 + DOT_BOX.x1) / 2, y: (DOT_BOX.y0 + DOT_BOX.y1) / 2 }, room),
      bar: spot(BAR_BOX, { x: (BAR_BOX.x0 + BAR_BOX.x1) / 2 - 45, y: BAR_BOX.y1 }, room),
      name: spot(NAME, HOLE, room, NAME_LARGER),
      hole: spot(PIN_BOX, HOLE, room, PIN_LARGER),
    }),
    [room]
  );

  /* ── the clock ── */
  const clock = useSharedValue(0);
  const over = useRef(false);
  const opened = useRef(onOpen);
  useEffect(() => {
    opened.current = onOpen;
  });
  const running = useRef<{ setActive: (on: boolean) => void } | null>(null);
  const finish = useCallback(() => {
    if (over.current) return;
    over.current = true;
    running.current?.setActive(false);
    void SplashScreen.hideAsync().catch(() => undefined);
    opened.current();
  }, []);
  const onFrame = useCallback(
    (frame: FrameInfo) => {
      "worklet";
      if (clock.value >= WHEN.end) return;
      clock.value = Math.min(WHEN.end, clock.value + Math.min(LONGEST_FRAME, frame.timeSincePreviousFrame ?? 0));
      if (clock.value >= WHEN.end) runOnJS(finish)();
    },
    [clock, finish]
  );
  const frames = useFrameCallback(onFrame, false);
  useEffect(() => {
    running.current = frames;
  }, [frames]);

  const drawn = given !== null;
  const [settled, setSettled] = useState(false);
  const [going, setGoing] = useState(false);
  useEffect(() => {
    const soon = setTimeout(() => setSettled(true), SETTLE);
    const late = setTimeout(finish, LATEST);
    return () => {
      clearTimeout(soon);
      clearTimeout(late);
    };
  }, [finish]);
  useEffect(() => {
    if (!ready || !dressed || !drawn || !settled) return;
    let b = 0;
    // Two frames on, this is on the screen under the phone's own picture, and taking that away changes nothing.
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => {
        // Android would fade its picture out over the start of this.
        if (Platform.OS === "android") SplashScreen.setOptions({ duration: 0 });
        void SplashScreen.hideAsync().catch(() => undefined);
        setGoing(true);
        running.current?.setActive(true);
      });
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [ready, dressed, drawn, settled]);

  /* ── what moves ── */
  const moving = useAnimatedStyle(() => ({ opacity: clock.value < WHEN.still ? 1 : 0 }));
  const flood1 = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0.001, floodAt(clock.value, 0)) }] }));
  const flood2 = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0.001, floodAt(clock.value, 1)) }] }));
  const flood3 = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0.001, floodAt(clock.value, 2)) }] }));
  const mark = useAnimatedStyle(() => {
    const m = markAt(clock.value, room);
    return { transform: centred(m.x, m.y, m.sx / room.big, at.mark) };
  }, [room, at]);
  const before = useAnimatedStyle(() => ({ opacity: markAt(clock.value, room).show < 1 ? 1 : 0 }), [room]);
  const after = useAnimatedStyle(() => ({ opacity: markAt(clock.value, room).show }), [room]);
  const bow = useAnimatedProps(() => ({ d: shapeAt(BOW_FROM, BOW_TO, runAt(clock.value)) }));
  const wave = useAnimatedProps(() => ({ d: shapeAt(WAVE_FROM, WAVE_TO, runAt(clock.value)) }));
  const u = useAnimatedStyle(() => placed(letterAt(clock.value, WHEN.u, room), at.u), [room, at]);
  const r = useAnimatedStyle(() => placed(letterAt(clock.value, WHEN.r, room), at.r), [room, at]);
  const pin = useAnimatedStyle(() => placed(pinAt(clock.value, room), at.pin), [room, at]);
  const dot = useAnimatedStyle(() => placed(dotAt(clock.value), at.dot), [at]);
  const bar = useAnimatedStyle(() => placed(barAt(clock.value, room), at.bar), [room, at]);
  const ring = useAnimatedStyle(() => {
    const g = ringAt(clock.value);
    return { opacity: g.show, transform: [{ scale: g.size }] };
  });

  /* ── the way in ── */
  const whole = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { transform: centred(g.x, g.y, g.s / NAME_LARGER, at.name) };
  }, [room, at]);
  const door = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { transform: centred(g.x, g.y, g.s / PIN_LARGER, at.hole) };
  }, [room, at]);
  const plug = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { opacity: g.plug, transform: [{ translateX: g.x }, { translateY: g.y }, { scale: g.s }] };
  }, [room]);
  const above = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { transform: [{ translateY: g.y - GAP * room.u * g.s - room.height - OVER }] };
  }, [room]);
  const below = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { transform: [{ translateY: g.y + GAP * room.u * g.s + OVER }] };
  }, [room]);
  const leftward = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { transform: [{ translateX: g.x - GAP * room.u * g.s - room.width - OVER }] };
  }, [room]);
  const rightward = useAnimatedStyle(() => {
    const g = enterAt(clock.value, room);
    return { transform: [{ translateX: g.x + GAP * room.u * g.s + OVER }] };
  }, [room]);

  const sheet = { position: "absolute" as const, left: -OVER, top: -OVER, width: width + OVER * 2, height: height + OVER * 2, backgroundColor: field };
  const reach = room.cover;
  const disc = { position: "absolute" as const, left: width / 2 - reach, top: height / 2 - reach, width: reach * 2, height: reach * 2, borderRadius: reach };
  const wide = PLUG * room.u;
  return (
    <View testID="opening" accessible accessibilityRole="image" accessibilityLabel="Duro!" onLayout={onLayout} style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {going ? <StatusBar style={hands} animated /> : null}

      <Animated.View style={[sheet, above]} />
      <Animated.View style={[sheet, below]} />
      <Animated.View style={[sheet, leftward]} />
      <Animated.View style={[sheet, rightward]} />
      <Animated.View style={[{ position: "absolute", left: -wide, top: -wide, width: wide * 2, height: wide * 2, borderRadius: wide, backgroundColor: field }, plug]} />
      <Animated.View style={[loose(at.name), whole]}>
        <Shape at={at.name} d={NAME_LAST} fill={name} />
      </Animated.View>
      <Animated.View style={[loose(at.hole), door]}>
        <Shape at={at.hole} d={PIN} fill={name} />
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: phone.ground }, moving]}>
        <Animated.View style={[disc, { backgroundColor: first }, flood1]} />
        <Animated.View style={[disc, { backgroundColor: second }, flood2]} />
        <Animated.View style={[disc, { backgroundColor: field }, flood3]} />
        <Animated.View style={[held(at.ring), ring]}>
          <Svg width={at.ring.width} height={at.ring.height} viewBox={at.ring.viewBox}>
            <Ellipse cx={PIN_TIP.x} cy={PIN_TIP.y} rx={RING_X} ry={RING_Y} fill="none" stroke={name} strokeWidth={7} />
          </Svg>
        </Animated.View>
        <Animated.View style={[loose(at.pin), pin]}>
          <Shape at={at.pin} d={PIN} fill={name} />
        </Animated.View>
        <Animated.View style={[loose(at.mark), mark]}>
          <Animated.View style={[StyleSheet.absoluteFill, before]}>
            <Shape at={at.mark} d={MARK_FIRST} fill={phone.mark} />
          </Animated.View>
          <Animated.View style={after}>
            <Svg width={at.mark.width} height={at.mark.height} viewBox={at.mark.viewBox}>
              <AnimatedPath animatedProps={bow} d={shapeAt(BOW_FROM, BOW_TO, 0)} fill={name} />
              <AnimatedPath animatedProps={wave} d={shapeAt(WAVE_FROM, WAVE_TO, 0)} fill={name} />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Animated.View style={[loose(at.u), u]}>
          <Shape at={at.u} d={LETTER_U} fill={name} />
        </Animated.View>
        <Animated.View style={[loose(at.r), r]}>
          <Shape at={at.r} d={LETTER_R} fill={name} />
        </Animated.View>
        <Animated.View style={[loose(at.dot), dot]}>
          <Shape at={at.dot} d={DOT} fill={name} />
        </Animated.View>
        <Animated.View style={[loose(at.bar), bar]}>
          <Shape at={at.bar} d={BAR} fill={name} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
