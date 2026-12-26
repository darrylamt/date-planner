/**
 * Spins the app's wheel (mobile/src/components/fun/wheelPhysics.ts) many
 * times and checks it: that everybody on it pays equally often, how long a
 * spin takes, that it always stops, and that it never stops with the pointer
 * on a line. No network, no database.
 *
 *   npx tsx scripts/wheel-check.ts [spins per wheel, default 12000]
 */
import { MIN_FLICK, atRest, flickOff, pushOff, repeats, segmentAt, still, turn, type Spin } from "../mobile/src/components/fun/wheelPhysics";

const SPINS = Number(process.argv[2] ?? 12_000);
let failed = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) failed += 1;
  console.log(`${ok ? "  ok " : "FAIL "} ${what}`);
};

/** Run one spin to its end, at a phone's frame rate. */
function run(s: Spin, seg: number, frame: () => number): { seconds: number; pegs: number } {
  let seconds = 0;
  let pegs = 0;
  while (!still(s, seg)) {
    const dt = frame();
    pegs += turn(s, dt, seg);
    seconds += dt;
    if (seconds > 30) return { seconds, pegs };
  }
  return { seconds, pegs };
}

/** How uneven a tally is, as a number of standard deviations (Wilson and Hilferty). */
function uneven(tally: number[], expected: number): number {
  const chi = tally.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
  const k = tally.length - 1;
  return (Math.cbrt(chi / k) - (1 - 2 / (9 * k))) / Math.sqrt(2 / (9 * k));
}

/** Where the pointer's line falls in its segment, 0 to 1, by the angle alone: a second opinion on `passed`. */
function byAngle(angle: number, seg: number, count: number): { index: number; toLine: number } {
  const at = (((-angle % 360) + 360) % 360) / seg;
  const within = at - Math.floor(at);
  return { index: Math.floor(at) % count, toLine: Math.min(within, 1 - within) * seg };
}

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];

console.log(`\nTapped spins, ${SPINS} per wheel`);
for (const names of [2, 3, 4, 5, 6, 8, 12]) {
  const count = names * repeats(names);
  const seg = 360 / count;
  const tally = new Array<number>(names).fill(0);
  const times: number[] = [];
  let near = Infinity;
  let disagree = 0;
  let stuck = 0;
  const s = atRest(seg);
  // Half the phones draw 120 frames a second, and all of them drop one now and then.
  const rate = names % 2 ? 1 / 120 : 1 / 60;
  for (let i = 0; i < SPINS; i += 1) {
    pushOff(s, Math.random(), Math.random());
    const { seconds } = run(s, seg, () => (Math.random() < 0.02 ? rate * 3 : rate));
    if (seconds > 30) stuck += 1;
    times.push(seconds);
    const at = segmentAt(s.passed, count);
    const seen = byAngle(s.angle, seg, count);
    if (seen.index !== at) disagree += 1;
    near = Math.min(near, seen.toLine);
    tally[at % names] += 1;
  }
  const expected = SPINS / names;
  const z = uneven(tally, expected);
  const worst = Math.max(...tally.map((n) => Math.abs(n / expected - 1)));
  console.log(
    ` ${String(names).padStart(2)} names, ${String(count).padStart(2)} segments: ${pct(times, 0.02).toFixed(1)}s to ${pct(times, 0.98).toFixed(1)}s, middle ${pct(times, 0.5).toFixed(1)}s; furthest from equal ${(worst * 100).toFixed(1)}%; nearest a line ${near.toFixed(2)} degrees`,
  );
  check(z < 3.5, `everybody pays equally often (z ${z.toFixed(1)})`);
  check(stuck === 0, "every spin stops");
  check(disagree === 0, "the segment it counts is the one the pointer is over");
  check(near > 1, "never on a line");
}

console.log("\nFlicks, both ways, twelve names, the same flick from the same place every time");
for (const speed of [MIN_FLICK, 700, 1100, 2000]) {
  for (const way of [1, -1]) {
    const count = 12;
    const seg = 360 / count;
    const tally = new Array<number>(count).fill(0);
    const times: number[] = [];
    const turns: number[] = [];
    let bad = 0;
    const spins = Math.min(SPINS, 3000);
    for (let i = 0; i < spins; i += 1) {
      const s = atRest(seg);
      flickOff(s, way * speed, Math.random(), Math.random());
      const { seconds } = run(s, seg, () => 1 / 60);
      times.push(seconds);
      turns.push(Math.abs(s.angle - seg / 2) / 360);
      const seen = byAngle(s.angle, seg, count);
      if (seen.index !== segmentAt(s.passed, count) || seconds > 30 || seen.toLine < 1) bad += 1;
      tally[seen.index] += 1;
    }
    const worst = Math.max(...tally.map((n) => Math.abs(n / (spins / count) - 1)));
    check(bad === 0 && worst < 0.3, `${way > 0 ? "clockwise    " : "anticlockwise"} at ${speed}: ${pct(times, 0.5).toFixed(1)}s, ${pct(turns, 0.02).toFixed(1)} to ${pct(turns, 0.98).toFixed(1)} turns; furthest from equal ${(worst * 100).toFixed(0)}%`);
  }
}

console.log(failed ? `\n${failed} checks failed` : "\nAll good");
process.exit(failed ? 1 : 0);
