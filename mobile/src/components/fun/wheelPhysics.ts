/*
 * How the wheel turns (owner, 26 Dec 2026: the old one was "still very bad").
 *
 * It was one eased turn to a segment picked beforehand. This is a wheel: it
 * is pushed, it rubs, and pegs round its rim knock a springy pointer aside
 * one at a time. Near the end it has to climb each peg, and when it cannot
 * it rocks back and settles, so nobody knows until it stops, the app
 * included. Where it stops is the answer.
 *
 * Only numbers here, so scripts/wheel-check.ts can spin it a few hundred
 * thousand times and count who pays. Everything is a worklet: it runs on the
 * UI thread, once a frame.
 *
 * Angles are degrees, clockwise. Time is seconds.
 */
export interface Spin {
  /** How far the wheel has turned. */
  angle: number;
  speed: number;
  /** How far the pointer's tip is pushed along the rim from where it hangs. */
  tip: number;
  tipSpeed: number;
  /** Pegs let past, clockwise less anticlockwise: which gap the pointer is in. */
  passed: number;
  /** Seconds of the push still to come, and how hard it is. */
  push: number;
  thrust: number;
  /** The air's drag on this spin, per second. A little different every time (luckyAir). */
  air: number;
}

/** The air's drag, per second, before luck; and the axle's rub, in degrees per second squared. */
const AIR = 0.5;
const RUB = 38;
/** What it takes to get past a peg: at 36 degrees a second it just makes it. */
const HOLD = (36 * 36) / 2;
/** How long the push behind a tapped spin lasts. */
const PUSH = 0.32;
/** The pointer's spring: how fast it swings back, and how soon it is still. */
const SWING = 52;
const DAMP = 0.32;
/** Small enough that no peg is stepped over at full speed. */
const STEP = 0.001;

/** A finger slower than this has nudged the wheel, not spun it. */
export const MIN_FLICK = 180;
/** Any real flick gets at least this much, so a shy one still goes round and nobody can place the wheel by hand. */
const LEAST = 900;
export const MAX_SPEED = 2000;

/** Half the way a peg carries the pointer before it slips off, in degrees. */
export function reach(seg: number): number {
  "worklet";
  return Math.min(3.5, seg * 0.16);
}

/**
 * How many times each name goes round. Two names make two huge halves with
 * nothing to wait for, so few names are repeated: always the same number of
 * times each, so everybody has the same chance.
 */
export function repeats(names: number): number {
  return names <= 2 ? 4 : names === 3 ? 3 : names <= 6 ? 2 : 1;
}

/** Still, with the pointer in the middle of the first segment. */
export function atRest(seg: number): Spin {
  "worklet";
  return { angle: seg / 2, speed: 0, tip: 0, tipSpeed: 0, passed: 0, push: 0, thrust: 0, air: AIR };
}

/** The same wheel, to be moved on without touching the one on screen. */
export function copyOf(s: Spin): Spin {
  "worklet";
  return { angle: s.angle, speed: s.speed, tip: s.tip, tipSpeed: s.tipSpeed, passed: s.passed, push: s.push, thrust: s.thrust, air: s.air };
}

/**
 * Where most of the luck is. The same gentle flick from the same place would
 * otherwise land on some names half as often again as on others
 * (scripts/wheel-check.ts), and somebody would learn to aim it. Nobody can
 * see that the air is a fifth thicker than last time.
 */
function luckyAir(luck: number): number {
  "worklet";
  return AIR * (0.75 + luck * 0.5);
}

/** Tapped: pushed up to speed as a hand would, a different push every time. Both lucks are 0 to 1. */
export function pushOff(s: Spin, luck: number, air: number): void {
  "worklet";
  s.air = luckyAir(air);
  s.speed = Math.max(0, s.speed);
  s.push = PUSH;
  s.thrust = (1050 + luck * 600) / PUSH;
}

/** Flicked: off at the speed of the finger, near enough. */
export function flickOff(s: Spin, speed: number, luck: number, air: number): void {
  "worklet";
  s.air = luckyAir(air);
  const size = Math.min(MAX_SPEED, Math.max(LEAST, Math.abs(speed)));
  s.push = 0;
  s.speed = Math.sign(speed) * size * (0.86 + luck * 0.28);
}

/** Where the pegs and the pointer touch now that the wheel has moved. Returns pegs let past. */
function touch(s: Spin, seg: number, h: number, d: number): number {
  "worklet";
  // The next peg from the left, pressing the tip right; and the last one, pressing it left.
  const left = s.angle - (s.passed + 1) * seg + h;
  const right = s.angle - s.passed * seg - h;
  if (left >= 2 * h) {
    s.passed += 1;
    s.tip = Math.max(s.tip, 2 * h);
    s.tipSpeed = 0;
    return 1;
  }
  if (right <= -2 * h) {
    s.passed -= 1;
    s.tip = Math.min(s.tip, -2 * h);
    s.tipSpeed = 0;
    return 1;
  }
  if (left > 0 && left >= s.tip) {
    s.tip = left;
    s.tipSpeed = 0;
  } else if (right < 0 && right <= s.tip) {
    s.tip = right;
    s.tipSpeed = 0;
  } else {
    s.tipSpeed += (-SWING * SWING * s.tip - 2 * DAMP * SWING * s.tipSpeed) * d;
    s.tip += s.tipSpeed * d;
  }
  return 0;
}

/** What the pointer does to the wheel: nothing, unless a peg is leaning on it. */
function pointerPull(s: Spin, seg: number, h: number): number {
  "worklet";
  const left = s.angle - (s.passed + 1) * seg + h;
  if (left > 0 && left >= s.tip) return (-HOLD * left) / (2 * h * h);
  const right = s.angle - s.passed * seg - h;
  if (right < 0 && right <= s.tip) return (-HOLD * right) / (2 * h * h);
  return 0;
}

/** Turn on for `dt` seconds. Changes `s`, and returns how many pegs went by. */
export function turn(s: Spin, dt: number, seg: number): number {
  "worklet";
  const h = reach(seg);
  const steps = Math.max(1, Math.ceil(dt / STEP));
  const d = dt / steps;
  let pegs = 0;
  for (let i = 0; i < steps; i += 1) {
    let pull = pointerPull(s, seg, h) - s.air * s.speed;
    let rub = RUB;
    if (s.push > 0) {
      pull += s.thrust;
      s.push -= d;
      rub = 0;
    }
    if (s.speed === 0) {
      // Held still by the rub unless something pulls harder than it.
      if (Math.abs(pull) > rub) s.speed = (pull - Math.sign(pull) * rub) * d;
    } else {
      const next = s.speed + (pull - Math.sign(s.speed) * rub) * d;
      // Rubbing stops a wheel; it never starts it the other way.
      s.speed = next * s.speed < 0 ? 0 : next;
    }
    s.angle += s.speed * d;
    pegs += touch(s, seg, h, d);
  }
  return pegs;
}

/** Under a finger: the wheel goes where the finger has taken it, and the pegs still knock. */
export function follow(s: Spin, to: number, dt: number, seg: number): number {
  "worklet";
  const h = reach(seg);
  const steps = Math.max(1, Math.ceil(dt / STEP));
  const by = (to - s.angle) / steps;
  let pegs = 0;
  for (let i = 0; i < steps; i += 1) {
    s.angle += by;
    pegs += touch(s, seg, h, dt / steps);
  }
  s.speed = 0;
  return pegs;
}

/** Stopped, pointer and all. */
export function still(s: Spin, seg: number): boolean {
  "worklet";
  if (s.speed !== 0 || s.push > 0) return false;
  const h = reach(seg);
  if (Math.abs(pointerPull(s, seg, h)) > RUB) return false;
  const leaning = s.angle - (s.passed + 1) * seg + h > 0 || s.angle - s.passed * seg - h < 0;
  return leaning || (Math.abs(s.tip) < 0.05 && Math.abs(s.tipSpeed) < 1);
}

/** The segment the pointer is in. They are drawn clockwise from the top, so the wheel reads backwards. */
export function segmentAt(passed: number, count: number): number {
  "worklet";
  return (((-passed - 1) % count) + count) % count;
}

/** How fast a finger was turning the wheel as it let go: its speed along the rim, not towards or away from the hub. */
export function flickSpeed(x: number, y: number, vx: number, vy: number, radius: number): number {
  "worklet";
  // Close to the hub a small slip is a huge turn, so it is measured from no nearer than this.
  const r2 = Math.max(x * x + y * y, radius * radius * 0.16);
  const speed = (((x * vy - y * vx) / r2) * 180) / Math.PI;
  return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed));
}
