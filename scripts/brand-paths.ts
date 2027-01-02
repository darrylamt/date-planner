/**
 * The logo's shapes as outlines, for the app's opening (mobile/src/components/Opening.tsx).
 *
 *   npx tsx scripts/brand-paths.ts          (add --look <folder> for pictures of how close they are)
 *
 * There is no vector of the logo, only the designer's sheet, which
 * brand-assets.ts cuts into the files read here: the wordmark, and the D that
 * the phone shows by itself while the app starts. This follows the edge of
 * each shape and lays curves along it. Nothing is drawn by hand, so when a
 * better file arrives, run brand-assets.ts and then this.
 *
 * The D's two pieces are written twice, as the phone shows them and as they
 * are in the name, in the same number of curves each: that is what lets one
 * become the other, point by point.
 */
import fs from "fs";
import path from "path";
import sharp from "sharp";

type P = { x: number; y: number };
type Curve = [P, P, P, P];

const root = process.cwd();
const OUT = path.join(root, "mobile/src/lib/brandPaths.ts");

const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const times = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });
const dot = (a: P, b: P) => a.x * b.x + a.y * b.y;
const size = (a: P) => Math.hypot(a.x, a.y);
const unit = (a: P): P => times(a, 1 / (size(a) || 1));

/* ── following an edge ────────────────────────────────────────────────── */

/** How much of each pixel the shape covers, from 0 to 1, with an empty border round it. */
async function cover(file: string) {
  const { data, info } = await sharp(path.join(root, file)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const w = info.width + 2;
  const h = info.height + 2;
  const a = new Float32Array(w * h);
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) a[(y + 1) * w + x + 1] = data[y * info.width + x] / 255;
  return { a, w, h };
}

/** Every edge in the picture as a closed line of points, in its own pixels. */
function edges({ a, w, h }: { a: Float32Array; w: number; h: number }): P[][] {
  const at = (x: number, y: number) => a[y * w + x];
  // A crossing is on the line between two pixels: across (0) or down (1) from x, y.
  const key = (x: number, y: number, down: number) => (y * w + x) * 2 + down;
  const where = new Map<number, P>();
  const next = new Map<number, number>();
  const cross = (x: number, y: number, down: number) => {
    const k = key(x, y, down);
    if (!where.has(k)) {
      const from = at(x, y);
      const to = down ? at(x, y + 1) : at(x + 1, y);
      const t = (0.5 - from) / (to - from);
      // The middle of a pixel is half a pixel in, less the border.
      where.set(k, { x: x - 0.5 + (down ? 0 : t), y: y - 0.5 + (down ? t : 0) });
    }
    return k;
  };
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const tl = at(x, y) > 0.5;
      const tr = at(x + 1, y) > 0.5;
      const br = at(x + 1, y + 1) > 0.5;
      const bl = at(x, y + 1) > 0.5;
      const top = () => cross(x, y, 0);
      const bottom = () => cross(x, y + 1, 0);
      const left = () => cross(x, y, 1);
      const right = () => cross(x + 1, y, 1);
      const go = (from: number, to: number) => next.set(from, to);
      // The shape is kept on the right-hand side of the way round.
      const kind = (tl ? 8 : 0) + (tr ? 4 : 0) + (br ? 2 : 0) + (bl ? 1 : 0);
      if (kind === 1) go(left(), bottom());
      else if (kind === 2) go(bottom(), right());
      else if (kind === 3) go(left(), right());
      else if (kind === 4) go(right(), top());
      else if (kind === 6) go(bottom(), top());
      else if (kind === 7) go(left(), top());
      else if (kind === 8) go(top(), left());
      else if (kind === 9) go(top(), bottom());
      else if (kind === 11) go(top(), right());
      else if (kind === 12) go(right(), left());
      else if (kind === 13) go(right(), bottom());
      else if (kind === 14) go(bottom(), left());
      else if (kind === 5) { go(left(), bottom()); go(right(), top()); }
      else if (kind === 10) { go(top(), left()); go(bottom(), right()); }
    }
  }
  const loops: P[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: P[] = [];
    let k = start;
    while (!seen.has(k)) {
      seen.add(k);
      loop.push(where.get(k)!);
      k = next.get(k)!;
    }
    if (loop.length > 60) loops.push(loop);
  }
  return loops;
}

/** The same line with a point every `step` pixels, and the stairs of the pixels ironed out of it. */
function even(loop: P[], step = 1, iron = 1.6): P[] {
  const lengths = [0];
  for (let i = 0; i < loop.length; i++) lengths.push(lengths[i] + size(sub(loop[(i + 1) % loop.length], loop[i])));
  const whole = lengths[loop.length];
  const n = Math.round(whole / step);
  const out: P[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const want = (i * whole) / n;
    while (lengths[j + 1] < want) j++;
    const t = (want - lengths[j]) / (lengths[j + 1] - lengths[j] || 1);
    out.push(add(times(loop[j], 1 - t), times(loop[(j + 1) % loop.length], t)));
  }
  const reach = Math.ceil(iron * 3);
  return out.map((_, i) => {
    let sum = { x: 0, y: 0 };
    let all = 0;
    for (let d = -reach; d <= reach; d++) {
      const g = Math.exp((-d * d) / (2 * iron * iron));
      sum = add(sum, times(out[(i + d + n) % n], g));
      all += g;
    }
    return times(sum, 1 / all);
  });
}

const box = (pts: P[]) => ({
  x0: Math.min(...pts.map((p) => p.x)),
  x1: Math.max(...pts.map((p) => p.x)),
  y0: Math.min(...pts.map((p) => p.y)),
  y1: Math.max(...pts.map((p) => p.y)),
});

/* ── laying curves along it ───────────────────────────────────────────── */

const on = (c: Curve, t: number): P => {
  const u = 1 - t;
  return add(add(times(c[0], u * u * u), times(c[1], 3 * u * u * t)), add(times(c[2], 3 * u * t * t), times(c[3], t * t * t)));
};

/** One curve along some points, leaving and arriving in the directions given (Schneider's way), and how far out it is at worst. */
function lay(pts: P[], out: P, into: P): { c: Curve; off: number; worst: number } {
  const n = pts.length;
  const a = pts[0];
  const b = pts[n - 1];
  let u = [0];
  for (let i = 1; i < n; i++) u.push(u[i - 1] + size(sub(pts[i], pts[i - 1])));
  u = u.map((v) => v / (u[n - 1] || 1));
  const third = size(sub(b, a)) / 3;
  let c: Curve = [a, add(a, times(out, third)), add(b, times(into, third)), b];
  for (let round = 0; round < 24; round++) {
    let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const t = u[i];
      const s = 1 - t;
      const a1 = times(out, 3 * s * s * t);
      const a2 = times(into, 3 * s * t * t);
      const rest = sub(pts[i], add(times(a, s * s * s + 3 * s * s * t), times(b, t * t * t + 3 * s * t * t)));
      c00 += dot(a1, a1);
      c01 += dot(a1, a2);
      c11 += dot(a2, a2);
      x0 += dot(a1, rest);
      x1 += dot(a2, rest);
    }
    const det = c00 * c11 - c01 * c01;
    let l = det ? (x0 * c11 - x1 * c01) / det : third;
    let r = det ? (c00 * x1 - c01 * x0) / det : third;
    const least = third * 0.05;
    if (!(l > least) || !(r > least)) { l = third; r = third; }
    c = [a, add(a, times(out, l)), add(b, times(into, r)), b];
    // Each point to the nearest place on the curve, once round Newton.
    u = u.map((t, i) => {
      const s = 1 - t;
      const d1 = add(add(times(sub(c[1], c[0]), 3 * s * s), times(sub(c[2], c[1]), 6 * s * t)), times(sub(c[3], c[2]), 3 * t * t));
      const d2 = add(times(add(sub(c[2], times(c[1], 2)), c[0]), 6 * s), times(add(sub(c[3], times(c[2], 2)), c[1]), 6 * t));
      const gap = sub(on(c, t), pts[i]);
      const under = dot(d1, d1) + dot(gap, d2);
      return under ? Math.min(1, Math.max(0, t - dot(gap, d1) / under)) : t;
    });
  }
  let off = 0;
  let worst = 0;
  for (let i = 0; i < n; i++) {
    const d = size(sub(on(c, u[i]), pts[i]));
    if (d > off) { off = d; worst = i; }
  }
  return { c, off, worst };
}

/** The straight line between two ends, if that is what the points are: an edge drawn straight stays straight. */
function straight(pts: P[], near: number): Curve | null {
  const a = pts[0];
  const b = pts[pts.length - 1];
  const along = unit(sub(b, a));
  if (pts.length < 20 || pts.some((p) => Math.abs((p.x - a.x) * along.y - (p.y - a.y) * along.x) > near)) return null;
  return [a, add(a, times(sub(b, a), 1 / 3)), add(a, times(sub(b, a), 2 / 3)), b];
}

/** Which way the line is going at a point, looked at over a few pixels either side. */
const going = (loop: P[], i: number, reach = 4): P => {
  const n = loop.length;
  return unit(sub(loop[(i + reach) % n], loop[(i - reach + n) % n]));
};

/** The points from one place on a loop to another, both ends in. */
const between = (loop: P[], from: number, to: number): P[] => {
  const n = loop.length;
  const many = ((to - from + n) % n) + 1;
  return Array.from({ length: many === 1 ? n + 1 : many }, (_, i) => loop[(from + i) % n]);
};

/** As few curves as follow the whole loop to within `near` pixels. */
function follow(loop: P[], near: number): Curve[] {
  const n = loop.length;
  const turns = bends(loop);
  const cuts = turns.length ? turns.flatMap((i) => [(i - 6 + n) % n, (i + 6) % n]) : [0, Math.round(n / 3), Math.round((2 * n) / 3)];
  cuts.sort((a, b) => a - b);
  const walk = (from: number, pts: P[]): Curve[] => {
    const to = from + pts.length - 1;
    const ruled = straight(pts, near);
    if (ruled) return [ruled];
    const { c, off, worst } = lay(pts, going(loop, from % n), times(going(loop, to % n), -1));
    if (off <= near || pts.length < 9) return [c];
    const cut = Math.min(pts.length - 5, Math.max(4, worst));
    return [...walk(from, pts.slice(0, cut + 1)), ...walk(from + cut, pts.slice(cut))];
  };
  return cuts.flatMap((from, i) => {
    const to = cuts[(i + 1) % cuts.length];
    return from === to ? [] : walk(from, between(loop, from, to));
  });
}

/** Where the line turns a corner: the sharpest point of each. */
function bends(loop: P[], over = 0.75): number[] {
  const n = loop.length;
  const turn = loop.map((_, i) => {
    const a = going(loop, (i - 7 + n) % n, 3);
    const b = going(loop, (i + 7) % n, 3);
    return Math.abs(Math.atan2(a.x * b.y - a.y * b.x, dot(a, b)));
  });
  return loop.flatMap((_, i) => {
    if (turn[i] < over) return [];
    for (let d = 1; d <= 12; d++) if (turn[(i + d) % n] > turn[i] || turn[(i - d + n) % n] >= turn[i]) return [];
    return [i];
  });
}

/**
 * The same piece in two drawings, each in as many curves as the other and
 * starting from the same place. `marks` are the corners they share, in order,
 * roughly where they are in each.
 */
function pair(one: P[], two: P[], marks: { one: P; two: P; corner: boolean }[], near: number): { one: Curve[]; two: Curve[] } {
  const find = (loop: P[], p: P, corner: boolean) => {
    const from = corner ? bends(loop, 0.55) : loop.map((_, i) => i);
    return from.reduce((best, i) => (size(sub(loop[i], p)) < size(sub(loop[best], p)) ? i : best), from[0]);
  };
  const set = [
    { loop: one, at: marks.map((m) => find(one, m.one, m.corner)) },
    { loop: two, at: marks.map((m) => find(two, m.two, m.corner)) },
  ];
  // Round each corner is a curve of its own, so that it stays as round as it was drawn.
  const half = marks.map((m) => (m.corner ? 7 : 0));
  const outs: Curve[][] = [[], []];
  marks.forEach((m, k) => {
    const after = (k + 1) % marks.length;
    if (m.corner)
      set.forEach(({ loop, at }, s) => {
        const n = loop.length;
        const from = (at[k] - half[k] + n) % n;
        const to = (at[k] + half[k]) % n;
        outs[s].push(lay(between(loop, from, to), going(loop, from), times(going(loop, to), -1)).c);
      });
    const along = (many: number) =>
      set.map(({ loop, at }) => {
        const n = loop.length;
        const pts = between(loop, (at[k] + half[k]) % n, (at[after] - half[after] + n) % n);
        const first = (at[k] + half[k]) % n;
        return Array.from({ length: many }, (_, i) => {
          const a = Math.round((i * (pts.length - 1)) / many);
          const b = Math.round(((i + 1) * (pts.length - 1)) / many);
          return lay(pts.slice(a, b + 1), going(loop, (first + a) % n), times(going(loop, (first + b) % n), -1));
        });
      });
    let many = 1;
    let got = along(many);
    while (many < 8 && Math.max(...got.flat().map((g) => g.off)) > near) got = along(++many);
    got.forEach((g, s) => outs[s].push(...g.map((x) => x.c)));
  });
  return { one: outs[0], two: outs[1] };
}

/* ── writing them down ────────────────────────────────────────────────── */

const short = (v: number) => String(Math.round(v * 10) / 10);
const line = (curves: Curve[]) =>
  `M${short(curves[0][0].x)} ${short(curves[0][0].y)}` + curves.map((c) => `C${c.slice(1).map((p) => `${short(p.x)} ${short(p.y)}`).join(" ")}`).join("") + "Z";
/** The first point, then the three that each curve adds, as one list of numbers. */
const numbers = (curves: Curve[]) => [curves[0][0], ...curves.flatMap((c) => c.slice(1))].flatMap((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);

async function main() {
  const word = edges(await cover("public/brand/duro-wordmark.png")).map((l) => even(l));
  const mark = edges(await cover("mobile/assets/splash-icon.png")).map((l) => even(l));
  const has = (loops: P[][], x: number, y: number) => {
    // The smallest loop whose box holds the point.
    const hit = loops.filter((l) => { const b = box(l); return b.x0 <= x && x <= b.x1 && b.y0 <= y && y <= b.y1; });
    hit.sort((a, b) => size({ x: box(a).x1 - box(a).x0, y: box(a).y1 - box(a).y0 }) - size({ x: box(b).x1 - box(b).x0, y: box(b).y1 - box(b).y0 }));
    return hit[0];
  };
  const wBow = has(word, 300, 60);
  const wWave = has(word, 500, 400);
  const [u, r] = [has(word, 390, 200), has(word, 640, 120)];
  const [pin, hole] = [has(word, 800, 200), has(word, 885, 205)];
  const [bar, point] = [has(word, 1110, 60), has(word, 1054, 360)];
  const mBow = has(mark, 400, 100);
  const mWave = has(mark, 100, 380);

  const bow = pair(mBow, wBow, [
    { one: { x: 70, y: 67 }, two: { x: 10, y: 37 }, corner: true },
    { one: { x: 354, y: 378 }, two: { x: 272, y: 323 }, corner: true },
    { one: { x: 249, y: 341 }, two: { x: 170, y: 288 }, corner: true },
    { one: { x: 194, y: 156 }, two: { x: 116, y: 115 }, corner: true },
    { one: { x: 192, y: 249 }, two: { x: 115, y: 220 }, corner: true },
    { one: { x: 70, y: 264 }, two: { x: 12, y: 226 }, corner: true },
  ], 1);
  const wave = pair(mWave, wWave, [
    { one: { x: 67, y: 340 }, two: { x: 10, y: 283 }, corner: false },
    { one: { x: 273, y: 256 }, two: { x: 199, y: 226 }, corner: true },
    { one: { x: 202, y: 321 }, two: { x: 133, y: 272 }, corner: false },
    { one: { x: 431, y: 432 }, two: { x: 842, y: 380 }, corner: true },
    { one: { x: 75, y: 429 }, two: { x: 13, y: 370 }, corner: true },
  ], 1);

  // The phone's picture laid over the name so that one D is on the other.
  const [a, b] = [box(mBow), box(wBow)];
  const fit = ((b.x1 - b.x0) / (a.x1 - a.x0) + (b.y1 - b.y0) / (a.y1 - a.y0)) / 2;
  const middle = { x: b.x0 + (256 - a.x0) * fit, y: b.y0 + (256 - a.y0) * fit };

  const near = 0.9;
  const still = { u: line(follow(u, near)), r: line(follow(r, near)), pin: line(follow(pin, near)) + line(follow(hole, near)), bar: line(follow(bar, near)), dot: line(follow(point, near)) };
  const ring = box(hole);
  const tip = pin.reduce((a, b) => (b.y > a.y ? b : a));
  const all = [wBow, wWave, u, r, pin, bar, point].map(box);
  const span = { x0: Math.min(...all.map((b) => b.x0)), x1: Math.max(...all.map((b) => b.x1)), y0: Math.min(...all.map((b) => b.y0)), y1: Math.max(...all.map((b) => b.y1)) };
  const rounded = (b: ReturnType<typeof box>) => `{ x0: ${short(b.x0)}, y0: ${short(b.y0)}, x1: ${short(b.x1)}, y1: ${short(b.y1)} }`;

  const text = `// Generated by scripts/brand-paths.ts from the brand's own files. Do not edit.

/** The whole name, in the units its shapes are written in. */
export const NAME = ${rounded(span)};

/** The D as the phone shows it before the app has started, in the ${512} units of that picture. */
export const MARK_SIZE = 512;
/** With one D laid over the other: how big one of its units is in the name's, and where its middle falls. */
export const MARK_IN_NAME = { scale: ${Math.round(fit * 1000) / 1000}, x: ${short(middle.x)}, y: ${short(middle.y)} };
export const MARK_BOW: number[] = ${JSON.stringify(numbers(bow.one))};
export const MARK_WAVE: number[] = ${JSON.stringify(numbers(wave.one))};

/** The same two pieces as they are in the name, in the same curves: a first point, then three for each. */
export const BOW: number[] = ${JSON.stringify(numbers(bow.two))};
export const WAVE: number[] = ${JSON.stringify(numbers(wave.two))};

/** The rest of it, with the box each is in. */
export const LETTER_U = ${JSON.stringify(still.u)};
export const LETTER_U_BOX = ${rounded(box(u))};
export const LETTER_R = ${JSON.stringify(still.r)};
export const LETTER_R_BOX = ${rounded(box(r))};
export const PIN = ${JSON.stringify(still.pin)};
export const PIN_BOX = ${rounded(box(pin))};
export const PIN_TIP = { x: ${short(tip.x)}, y: ${short(tip.y)} };
/** The hole in the pin. */
export const HOLE = { x: ${short((ring.x0 + ring.x1) / 2)}, y: ${short((ring.y0 + ring.y1) / 2)}, r: ${short(Math.min(ring.x1 - ring.x0, ring.y1 - ring.y0) / 2)} };
export const BAR = ${JSON.stringify(still.bar)};
export const BAR_BOX = ${rounded(box(bar))};
export const DOT = ${JSON.stringify(still.dot)};
export const DOT_BOX = ${rounded(box(point))};
`;
  fs.writeFileSync(OUT, text);
  console.log(`curves: bow ${bow.one.length}, wave ${wave.one.length}, u ${(still.u.match(/C/g) ?? []).length}, r ${(still.r.match(/C/g) ?? []).length}, pin ${(still.pin.match(/C/g) ?? []).length}, bar ${(still.bar.match(/C/g) ?? []).length}, dot ${(still.dot.match(/C/g) ?? []).length}; ${text.length} bytes`);

  const look = process.argv.indexOf("--look");
  if (look < 0) return;
  // The outlines laid over the picture they came from: what one has and the other has not is left in red.
  const folder = process.argv[look + 1];
  for (const [name, file, w, h, d] of [
    ["name", "public/brand/duro-wordmark.png", 1200, 438, [line(bow.two), line(wave.two), still.u, still.r, still.pin, still.bar, still.dot].join("")],
    ["mark", "mobile/assets/splash-icon.png", 512, 512, [line(bow.one), line(wave.one)].join("")],
  ] as const) {
    const drawn = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path fill="#fff" fill-rule="evenodd" d="${d}"/></svg>`)).ensureAlpha().extractChannel(3).raw().toBuffer();
    const real = await sharp(path.join(root, file)).ensureAlpha().extractChannel(3).raw().toBuffer();
    const px = Buffer.alloc(w * h * 3);
    let out = 0;
    let most = 0;
    for (let i = 0; i < w * h; i++) {
      const gap = Math.abs(drawn[i] - real[i]);
      if (gap > 127) out++;
      most += gap / 255;
      px[i * 3] = Math.max(drawn[i] >> 1, gap);
      px[i * 3 + 1] = drawn[i] >> 1;
      px[i * 3 + 2] = drawn[i] >> 1;
    }
    await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(folder, `over-${name}.png`));
    console.log(`${name}: ${out} pixels of ${w * h} on the wrong side, ${Math.round(most)} in all`);
  }
}

void main();
