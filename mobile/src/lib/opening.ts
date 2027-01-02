import { BOW, HOLE, MARK_BOW, MARK_IN_NAME, MARK_SIZE, MARK_WAVE, NAME, PIN_TIP, WAVE } from "./brandPaths";

/*
 * How the app opens (owner, 2 Jan 2027, who asked for the whole name, moving,
 * and for it to play to its end before the app is seen). The D that the phone
 * shows by itself slides over and its short wave runs out under the rest of
 * the name; the letters come up as it passes them, the pin leaps out of the D
 * and lands at the end of it, and the "!" drops. Then the way in is through
 * the hole in the pin.
 *
 * The look's colours open out of the middle of the D, and the D is in its new
 * colour as far as they have come. Nothing sets off at full speed: it is a
 * frame or two getting there. Both were otherwise at first, the colour and the
 * speed each changing in a single frame, and that was half of what made the
 * beginning look like a stumble (the other half is in lib/behindOpening.ts).
 *
 * Every piece is where it is because of the time and nothing else, so it is
 * all here, in plain functions, and Opening.tsx only draws it. Times are in
 * thousandths of a second, and places in the units of the name (brandPaths.ts)
 * unless it says points.
 */

export const WHEN = {
  /** The D is pressed, and let go. */
  press: 0,
  pressed: 140,
  /** The look's own colours open out of it. */
  flood: 60,
  flooded: 580,
  /** Each colour after the one before. */
  ring: 70,
  /** The D goes to its place, and its wave runs out. */
  slide: 220,
  slid: 750,
  run: 280,
  ran: 870,
  u: 520,
  r: 600,
  grow: 330,
  /** The pin leaves, and lands. */
  leap: 470,
  land: 930,
  dot: 985,
  bar: 1010,
  /** Everything has come to rest, and the name is read. */
  still: 1400,
  /** A small step back before the way in. From `still` to here nothing moves, so this is where it waits for the app behind if it has to. */
  back: 1600,
  /** In through the pin. */
  enter: 1750,
  end: 2300,
};

/** The sizes of things on one screen. */
export interface Room {
  width: number;
  height: number;
  /** Points to one unit of the name, and where its zero is on the screen. */
  u: number;
  ox: number;
  oy: number;
  /** How much larger the D is in the phone's own picture than in the name. */
  big: number;
  /** From the middle of the screen to past its corners. */
  cover: number;
  /** How many times larger the pin's hole is than in the name once it is past them too. */
  through: number;
}

/** The phone's own picture of the D is this many points across (app.json). */
export const MARK_POINTS = 160;
const SIDE = 24;
const WIDEST = 430;

export function roomFor(width: number, height: number): Room {
  const u = Math.min(width - SIDE * 2, WIDEST) / (NAME.x1 - NAME.x0);
  const cover = Math.hypot(width, height) / 2 + 12;
  return {
    width,
    height,
    u,
    ox: width / 2 - ((NAME.x0 + NAME.x1) / 2) * u,
    oy: height / 2 - ((NAME.y0 + NAME.y1) / 2) * u,
    big: MARK_POINTS / MARK_SIZE / (MARK_IN_NAME.scale * u),
    cover,
    through: cover / (HOLE.r * u),
  };
}

/* ── the ways things move ─────────────────────────────────────────────── */

/** How much of a stretch of time has gone, from 0 to 1. */
export function part(t: number, from: number, to: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}
const between = (a: number, b: number, p: number): number => {
  "worklet";
  return a + (b - a) * p;
};
const slowing = (p: number): number => {
  "worklet";
  return 1 - Math.pow(1 - p, 3);
};
/** Off gently, from standing still: put in front of any of the others. */
const leaving = (p: number): number => {
  "worklet";
  return Math.pow(p, 1.5);
};
const gently = (p: number): number => {
  "worklet";
  return p * p * (3 - 2 * p);
};
/** There and a little past it, and back. `k` is how far past. */
const past = (p: number, k: number): number => {
  "worklet";
  const q = p - 1;
  return 1 + (k + 1) * q * q * q + k * q * q;
};
/** A knock, dying away: nothing at first, `p` counted in swings. */
const knock = (p: number, fade: number): number => {
  "worklet";
  return p <= 0 ? 0 : Math.exp(-p * fade) * Math.sin(p * Math.PI * 2);
};

/** Where a piece is: moved by x and y (points), made larger, turned (degrees), and how much of it shows. */
export interface Pose {
  x: number;
  y: number;
  sx: number;
  sy: number;
  turn: number;
  show: number;
}

/* ── the pieces ───────────────────────────────────────────────────────── */

/** The look's colours, opening out from the middle one after another: 0 to 1 of the way to the corners. The last is the one that stays. */
export function floodAt(t: number, ring: number): number {
  "worklet";
  const later = ring * WHEN.ring;
  return slowing(leaving(part(t, WHEN.flood + later, WHEN.flooded + later)));
}

/**
 * How far the first of them has come, which everything else is inside. Before
 * it starts, all the way: every piece is in its place by then, under a copy of
 * the phone's own picture, so that the phone has drawn each of them once
 * before any has to move.
 */
export function worldAt(t: number): number {
  "worklet";
  return t > 0 ? floodAt(t, 0) : 1;
}
/** When a piece is to be drawn as it is at: itself once it has started, and at rest before. */
export function placedAt(t: number): number {
  "worklet";
  return t > 0 ? t : WHEN.still;
}

/** The D and its wave. Its zero is the middle of the phone's picture, which goes from the middle of the screen to its place in the name. */
export function markAt(t: number, room: Room): Pose {
  "worklet";
  const p = past(leaving(part(t, WHEN.slide, WHEN.slid)), 1.15);
  const squeeze = gently(part(t, WHEN.press, WHEN.pressed)) * (1 - past(leaving(part(t, WHEN.pressed, WHEN.pressed + 260)), 2.2));
  const s = between(room.big, 1, p) * (1 - 0.09 * squeeze);
  return {
    x: between(room.width / 2, room.ox + MARK_IN_NAME.x * room.u, p),
    y: between(room.height / 2, room.oy + MARK_IN_NAME.y * room.u, p),
    sx: s,
    sy: s,
    turn: 0,
    show: 1,
  };
}

/** How far the D's two pieces are from the phone's drawing of them to the name's. */
export function runAt(t: number): number {
  "worklet";
  return past(leaving(part(t, WHEN.run, WHEN.ran)), 0.9);
}

/** One of the letters, up out of the wave. Its zero is the middle of its foot. */
export function letterAt(t: number, from: number, room: Room): Pose {
  "worklet";
  const p = part(t, from, from + WHEN.grow);
  const q = past(p, 2);
  // The pin coming down knocks it, and the nearer letter first.
  const knocked = WHEN.land + 15 + (WHEN.r - from) * 0.7;
  const hop = Math.sin(part(t, knocked, knocked + 190) * Math.PI);
  return { x: 0, y: (44 * (1 - slowing(p)) - 9 * hop) * room.u, sx: between(0.7, 1, slowing(p)), sy: Math.max(0.001, q), turn: 0, show: p > 0 ? 1 : 0 };
}

/** The pin, from behind the D to the end of the wave. Its zero is its point. */
export function pinAt(t: number, room: Room): Pose {
  "worklet";
  const p = part(t, WHEN.leap, WHEN.land);
  const s = between(0.12, 1, slowing(part(t, WHEN.leap, WHEN.leap + 300)));
  const landed = knock((t - WHEN.land) / 250, 2.6);
  return {
    // Over the letters early, and then down beside the "r" rather than through it.
    x: between(232 - PIN_TIP.x, 0, Math.sin((p * Math.PI) / 2)) * room.u,
    y: (between(250 - PIN_TIP.y, 0, p) - 4 * 370 * p * (1 - p)) * room.u,
    sx: s * (1 + 0.16 * landed),
    sy: s * (1 - 0.24 * landed),
    turn: between(-34, 6, p) * (1 - part(t, WHEN.land, WHEN.land + 90)),
    show: p > 0 ? 1 : 0,
  };
}

/** The ring that goes out from where it lands. */
export function ringAt(t: number): { size: number; show: number } {
  "worklet";
  const p = part(t, WHEN.land, WHEN.land + 460);
  return { size: between(0.06, 1, slowing(p)), show: p > 0 && p < 1 ? 0.55 * (1 - p) : 0 };
}

/** The dot of the "!", knocked up by the pin. Its zero is its middle. */
export function dotAt(t: number): Pose {
  "worklet";
  const p = part(t, WHEN.dot, WHEN.dot + 260);
  const s = Math.max(0.001, past(p, 2.4));
  return { x: 0, y: 0, sx: s, sy: s, turn: 0, show: p > 0 ? 1 : 0 };
}

/** And the rest of it, dropped on top. Its zero is its foot. */
export function barAt(t: number, room: Room): Pose {
  "worklet";
  const p = part(t, WHEN.bar, WHEN.bar + 150);
  const landed = knock((t - WHEN.bar - 150) / 200, 2.8);
  return { x: 46 * (1 - p * p) * room.u, y: (-210 * (1 - p * p) + 14 * landed) * room.u, sx: 1 + 0.07 * landed, sy: 1 - 0.1 * landed, turn: 6 * (1 - p * p) + 2 * landed, show: part(p, 0, 0.3) };
}

/** Going in: how much larger the name is, and where the middle of the pin's hole is on the screen (points). */
export function enterAt(t: number, room: Room): { s: number; x: number; y: number; plug: number } {
  "worklet";
  const p = part(t, WHEN.enter, WHEN.end);
  // Gently off, and then at one pace: as much larger again in every moment as in the one before.
  const gone = (Math.sqrt(p * p + 0.07) - Math.sqrt(0.07)) / (Math.sqrt(1.07) - Math.sqrt(0.07));
  // With a small step back before it, made up on the way.
  const back = 0.04 * Math.sin(part(t, WHEN.back, WHEN.enter) * Math.PI * 0.5) * (1 - p);
  const s = Math.exp(Math.log(room.through) * gone) * (1 - back);
  const over = part(p, 0, 0.75);
  const drift = over * over * (3 - 2 * over);
  return {
    s,
    x: between(room.ox + HOLE.x * room.u, room.width / 2, drift),
    y: between(room.oy + HOLE.y * room.u, room.height / 2, drift),
    plug: 1 - part(t, WHEN.enter - 60, WHEN.enter + 60),
  };
}

/* ── the D's shapes ───────────────────────────────────────────────────── */

/** The phone's drawing of them, laid over the name's. */
const laidOver = (from: number[]): number[] =>
  from.map((v, i) => (v - MARK_SIZE / 2) * MARK_IN_NAME.scale + (i % 2 ? MARK_IN_NAME.y : MARK_IN_NAME.x));

export const BOW_FROM = laidOver(MARK_BOW);
export const WAVE_FROM = laidOver(MARK_WAVE);
export const BOW_TO = BOW;
export const WAVE_TO = WAVE;

/** A shape that far from one drawing to the other, as a path. */
export function shapeAt(from: number[], to: number[], p: number): string {
  "worklet";
  let d = "";
  for (let i = 0; i < from.length; i += 2) {
    const x = Math.round((from[i] + (to[i] - from[i]) * p) * 10) / 10;
    const y = Math.round((from[i + 1] + (to[i + 1] - from[i + 1]) * p) * 10) / 10;
    d += i === 0 ? `M${x} ${y}` : `${i % 6 === 2 ? "C" : " "}${x} ${y}`;
  }
  return d + "Z";
}

/**
 * Moving a piece about its own zero. A view is turned and grown about its
 * middle, so what that leaves out is made up in how far it is moved. `vx` and
 * `vy` are from the zero to the view's middle, in points.
 */
export function aboutZero(pose: Pose, vx: number, vy: number): { x: number; y: number } {
  "worklet";
  const a = (pose.turn * Math.PI) / 180;
  const dx = vx * pose.sx;
  const dy = vy * pose.sy;
  return { x: pose.x - vx + dx * Math.cos(a) - dy * Math.sin(a), y: pose.y - vy + dx * Math.sin(a) + dy * Math.cos(a) };
}
