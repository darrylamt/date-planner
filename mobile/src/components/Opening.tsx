import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StatusBar as PhoneBar, StyleSheet, View, useColorScheme, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import Animated, { runOnJS, useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue, type FrameInfo } from "react-native-reanimated";
import Svg, { Ellipse, Path } from "react-native-svg";
import * as SplashScreen from "expo-splash-screen";
import { useAppearance } from "../lib/appearance";
import { appOpen, holdAnswers, isOpen, letAnswersIn, quiet } from "../lib/behindOpening";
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
  placedAt,
  ringAt,
  roomFor,
  runAt,
  shapeAt,
  worldAt,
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
 * Nothing of React's may change while it moves, here or behind it, or it is
 * seen to stumble (lib/behindOpening.ts says why). So it keeps no state that
 * changes once it has begun, it sets off only when the app behind has been put
 * together and the phone is drawing every frame on time, and it waits for the
 * same once more while the name is standing still.
 *
 * It is laid out twice. What moves is on top, piece by piece, all of it inside
 * the first of the colours, which opens over the phone's picture. Under it,
 * drawn from the start so that it is ready, is the finished name large enough
 * to go through, and the colour round it in four sheets that part. They meet
 * behind the pin, which is what makes the hole in it a way in.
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
/** From standing still it sets off once this many frames in a row have come sooner than this, and after `PATIENCE` whether they have or not. */
const ON_TIME = 25;
const IN_A_ROW = 4;
const PATIENCE = 600;
/** The name stands for no longer than this to be read, should nobody say go on. */
const READ = 1_000;
/** The first page is laid out behind the phone's picture for this long at least, and for no longer than `BUSY` more. */
const SETTLE = 250;
const BUSY = 1_200;
/** The smallest the colours are drawn: what is inside them is drawn as many times larger, and that has to be a number. */
const LEAST = 0.004;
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
const later = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Should any of it fail to draw, the app opens without it: nobody can be left here. */
class Without extends Component<{ onOver: () => void; children: ReactNode }, { it: boolean }> {
  state = { it: false };
  static getDerivedStateFromError() {
    return { it: true };
  }
  componentDidCatch(error: Error) {
    void SplashScreen.hideAsync().catch(() => undefined);
    void reportCrash(error, "opening");
    this.props.onOver();
  }
  render() {
    return this.state.it ? null : this.props.children;
  }
}

/** `ready` is done when nothing newer is about to start instead (freshUpdate.ts). */
export function Opening({ ready }: { ready: Promise<void> }) {
  // Its own to keep, so that the whole app is not drawn again for it to go away. Once only, should the app have to be put together again.
  const [over, setOver] = useState(isOpen);
  const end = useCallback(() => {
    setOver(true);
    appOpen();
  }, []);
  if (over) return null;
  return (
    <Without onOver={end}>
      <Name ready={ready} onOver={end} />
    </Without>
  );
}

function Name({ ready, onOver }: { ready: Promise<void>; onOver: () => void }) {
  const { look, ready: dressed } = useAppearance();
  const phone = PHONE[useColorScheme() === "dark" ? "dark" : "light"];
  const { first, second, field, name, clock: overIt } = COLOURS[look.id];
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
  /** The same for the pieces, which are at rest from `still`, and for the way in, which starts at `back`: what is not moving is not worked out again on every frame. */
  const coming = useSharedValue(0);
  const going = useSharedValue(WHEN.back);
  /** And how far the D is from the phone's drawing of it to the name's: given the same outline again, it would be drawn again. */
  const turned = useSharedValue(0);
  /** How far it has been told it may go. */
  const may = useSharedValue(0);
  /** Where it last set off from, how long it has stood since it got to the next, and how long of that it has been free to go. */
  const left = useSharedValue(-1);
  const stood = useSharedValue(0);
  const tried = useSharedValue(0);
  /** How many frames have come on time in a row. */
  const easy = useSharedValue(0);

  const done = useRef(false);
  const hands = useRef<{ soon?: ReturnType<typeof setTimeout>; on?: ReturnType<typeof PhoneBar.pushStackEntry> }>({});
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    void SplashScreen.hideAsync().catch(() => undefined);
    onOver();
  }, [onOver]);
  /** It stands still to be read. What has come for the app behind is let in, and when that has been drawn it goes on: at once, if nothing had. */
  const standing = useCallback(() => {
    letAnswersIn();
    void later(80)
      .then(() => quiet(4, 500))
      .then(() => {
        if (done.current) return;
        holdAnswers();
        may.value = WHEN.end;
      });
  }, [may]);

  const onFrame = useCallback(
    (frame: FrameInfo) => {
      "worklet";
      const now = clock.value;
      if (now >= WHEN.end) return;
      const gap = frame.timeSincePreviousFrame ?? LONGEST_FRAME;
      const row = gap < ON_TIME ? easy.value + 1 : 0;
      easy.value = row;
      // It can stand still in two places: before it starts, and where the name is read.
      const from = now < WHEN.back ? 0 : WHEN.back;
      if (left.value < from) {
        stood.value += gap;
        if (may.value <= now && (from === 0 || stood.value < READ)) return;
        tried.value += gap;
        if (row < IN_A_ROW && tried.value < PATIENCE) return;
        left.value = from;
        stood.value = 0;
        tried.value = 0;
      }
      const next = Math.min(from === 0 ? WHEN.back : WHEN.end, now + Math.min(LONGEST_FRAME, gap));
      clock.value = next;
      coming.value = Math.min(next, WHEN.still);
      going.value = Math.max(next, WHEN.back);
      turned.value = runAt(next);
      if (now < WHEN.still && next >= WHEN.still) runOnJS(standing)();
      if (next >= WHEN.end) runOnJS(finish)();
    },
    [clock, coming, going, turned, may, left, stood, tried, easy, standing, finish]
  );
  useFrameCallback(onFrame);

  const drawn = given !== null;
  useEffect(() => {
    const late = setTimeout(finish, LATEST);
    return () => clearTimeout(late);
  }, [finish]);
  useEffect(() => {
    if (!dressed || !drawn) return;
    let on = true;
    const clockHands = hands.current;
    void (async () => {
      await Promise.all([ready, later(SETTLE)]);
      if (!on || done.current) return;
      // Nothing more comes for the app behind from here, and what has come is put together first.
      holdAnswers();
      await quiet(5, BUSY);
      if (!on || done.current) return;
      // This is on the screen under the phone's own picture, and taking that away changes nothing. (Android would fade it out over the start of this.)
      if (Platform.OS === "android") SplashScreen.setOptions({ duration: 0 });
      void SplashScreen.hideAsync().catch(() => undefined);
      await quiet(1, 100);
      if (!on || done.current) return;
      may.value = WHEN.back;
      // The phone's own clock, in what can be read on the colour that is about to be behind it. Said to the phone, and not
      // drawn as a <StatusBar>, which would be a change of React's. (A browser has nothing to say it to.)
      clockHands.soon = setTimeout(() => {
        clockHands.on = PhoneBar.pushStackEntry?.({ barStyle: overIt === "light" ? "light-content" : "dark-content", animated: true });
      }, 200);
    })();
    return () => {
      on = false;
      clearTimeout(clockHands.soon);
      if (clockHands.on) PhoneBar.popStackEntry(clockHands.on);
      clockHands.on = undefined;
    };
  }, [ready, dressed, drawn, may, overIt]);

  /* ── what moves ── */
  const moving = useAnimatedStyle(() => ({ opacity: coming.value < WHEN.still ? 1 : 0 }));
  /** A copy of the phone's picture, over all of it until it starts. */
  const copy = useAnimatedStyle(() => ({ opacity: coming.value > 0 ? 0 : 1 }));
  const world = useAnimatedStyle(() => {
    const size = worldAt(coming.value);
    return { opacity: size > 0 ? 1 : 0, transform: [{ scale: Math.max(LEAST, size) }] };
  });
  /** What is inside it stays where it is and the size it is, however small its edge. */
  const steady = useAnimatedStyle(() => ({ transform: [{ scale: 1 / Math.max(LEAST, worldAt(coming.value)) }] }));
  const flood2 = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(LEAST, floodAt(coming.value, 1)) }] }));
  const flood3 = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(LEAST, floodAt(coming.value, 2)) }] }));
  const mark = useAnimatedStyle(() => {
    const m = markAt(coming.value, room);
    return { transform: centred(m.x, m.y, m.sx / room.big, at.mark) };
  }, [room, at]);
  const bow = useAnimatedProps(() => ({ d: shapeAt(BOW_FROM, BOW_TO, turned.value) }));
  const wave = useAnimatedProps(() => ({ d: shapeAt(WAVE_FROM, WAVE_TO, turned.value) }));
  const u = useAnimatedStyle(() => placed(letterAt(placedAt(coming.value), WHEN.u, room), at.u), [room, at]);
  const r = useAnimatedStyle(() => placed(letterAt(placedAt(coming.value), WHEN.r, room), at.r), [room, at]);
  const pin = useAnimatedStyle(() => placed(pinAt(placedAt(coming.value), room), at.pin), [room, at]);
  const dot = useAnimatedStyle(() => placed(dotAt(placedAt(coming.value)), at.dot), [at]);
  const bar = useAnimatedStyle(() => placed(barAt(placedAt(coming.value), room), at.bar), [room, at]);
  const ring = useAnimatedStyle(() => {
    // At rest there is none of it, so before the start it is as it is just after the pin lands.
    const g = ringAt(coming.value > 0 ? coming.value : WHEN.land + 60);
    return { opacity: g.show, transform: [{ scale: g.size }] };
  });

  /* ── the way in ── */
  const whole = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { transform: centred(g.x, g.y, g.s / NAME_LARGER, at.name) };
  }, [room, at]);
  const door = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { transform: centred(g.x, g.y, g.s / PIN_LARGER, at.hole) };
  }, [room, at]);
  const plug = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { opacity: g.plug, transform: [{ translateX: g.x }, { translateY: g.y }, { scale: g.s }] };
  }, [room]);
  const above = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { transform: [{ translateY: g.y - GAP * room.u * g.s - room.height - OVER }] };
  }, [room]);
  const below = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { transform: [{ translateY: g.y + GAP * room.u * g.s + OVER }] };
  }, [room]);
  const leftward = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { transform: [{ translateX: g.x - GAP * room.u * g.s - room.width - OVER }] };
  }, [room]);
  const rightward = useAnimatedStyle(() => {
    const g = enterAt(going.value, room);
    return { transform: [{ translateX: g.x + GAP * room.u * g.s + OVER }] };
  }, [room]);

  const sheet = { position: "absolute" as const, left: -OVER, top: -OVER, width: width + OVER * 2, height: height + OVER * 2, backgroundColor: field };
  const reach = room.cover;
  const disc = { position: "absolute" as const, left: width / 2 - reach, top: height / 2 - reach, width: reach * 2, height: reach * 2, borderRadius: reach };
  const wide = PLUG * room.u;
  /** The D as the phone draws it, where the phone has it. */
  const theirs = <Shape at={at.mark} d={MARK_FIRST} fill={phone.mark} />;
  return (
    <View testID="opening" accessible accessibilityRole="image" accessibilityLabel="Duro!" onLayout={onLayout} style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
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
        <Animated.View style={[loose(at.mark), mark]}>{theirs}</Animated.View>

        <Animated.View style={[disc, { backgroundColor: first, overflow: "hidden" }, world]}>
          <Animated.View style={[{ position: "absolute", left: reach - width / 2, top: reach - height / 2, width, height }, steady]}>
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
              <Svg width={at.mark.width} height={at.mark.height} viewBox={at.mark.viewBox}>
                <AnimatedPath animatedProps={bow} d={shapeAt(BOW_FROM, BOW_TO, 0)} fill={name} />
                <AnimatedPath animatedProps={wave} d={shapeAt(WAVE_FROM, WAVE_TO, 0)} fill={name} />
              </Svg>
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
        </Animated.View>

        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: phone.ground }, copy]}>
          <View style={[loose(at.mark), { transform: centred(width / 2, height / 2, 1, at.mark) }]}>{theirs}</View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
