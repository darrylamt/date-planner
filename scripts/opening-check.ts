/**
 * The app's opening, checked by its numbers (mobile/src/lib/opening.ts). No database, no app.
 *
 *   npx tsx scripts/opening-check.ts
 *
 * What would spoil it on a phone: starting anywhere but on the picture the
 * phone has up, setting off at full speed (it looked like a stumble, 2 Jan
 * 2027), a piece that is not at rest when the finished name takes over, moving
 * while it waits for the app behind it, or a way in that stops short of the
 * corners of a screen.
 */
import { HOLE, MARK_IN_NAME, NAME, PIN_BOX } from "../mobile/src/lib/brandPaths";
import { BOW_FROM, BOW_TO, MARK_POINTS, WAVE_FROM, WAVE_TO, WHEN, barAt, dotAt, enterAt, floodAt, letterAt, markAt, pinAt, placedAt, ringAt, roomFor, runAt, shapeAt, worldAt } from "../mobile/src/lib/opening";
import fs from "fs";
import path from "path";

let wrong = 0;
const say = (ok: boolean, what: string) => {
  if (ok) return;
  wrong++;
  console.log(`  wrong: ${what}`);
};
const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by;
/** The most its pace changes from one frame of a phone's to the next, in parts of `whole`. */
const jolt = (f: (t: number) => number, until: number, whole: number) => {
  const frame = 1000 / 60;
  let pace = 0;
  let most = 0;
  for (let t = frame; t <= until; t += frame) {
    const now = f(t) - f(t - frame);
    most = Math.max(most, Math.abs(now - pace));
    pace = now;
  }
  return most / whole;
};

// What the phone itself puts up (app.json), which this has to start on.
const app = JSON.parse(fs.readFileSync(path.join(process.cwd(), "mobile/app.json"), "utf8")).expo;
const splash = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen")[1];
say(splash.imageWidth === MARK_POINTS, `the phone's picture is ${splash.imageWidth} points wide, and the opening starts at ${MARK_POINTS}`);
const opening = fs.readFileSync(path.join(process.cwd(), "mobile/src/components/Opening.tsx"), "utf8");
say(opening.includes(`ground: "${splash.backgroundColor}"`) && opening.includes(`ground: "${splash.dark.backgroundColor}"`), "the ground it starts on is not the phone's");

say(BOW_FROM.length === BOW_TO.length && WAVE_FROM.length === WAVE_TO.length, "the D's two drawings are not in the same number of curves");
say((BOW_TO.length - 2) % 6 === 0 && (WAVE_TO.length - 2) % 6 === 0, "the D's shapes are not whole curves");

const screens: [string, number, number][] = [["iPhone SE", 375, 667], ["small Android", 360, 640], ["iPhone 15", 393, 852], ["iPhone 16 Pro Max", 440, 956], ["tall Android", 412, 915], ["iPad", 820, 1180]];
for (const [name, w, h] of screens) {
  const was = wrong;
  const room = roomFor(w, h);

  // On the phone's picture to begin with: its middle in the middle, at its size.
  const m = markAt(0, room);
  say(near(m.x, w / 2) && near(m.y, h / 2), `${name}: the D starts at ${m.x}, ${m.y}`);
  say(near(m.sx * room.u * MARK_IN_NAME.scale * 512, MARK_POINTS), `${name}: the D starts ${m.sx * room.u * MARK_IN_NAME.scale * 512} points wide`);
  say(m.show === 1 && near(runAt(0), 0, 1e-9) && near(floodAt(0, 0), 0, 1e-9), `${name}: something has moved before it starts`);
  // Every piece is drawn once, in its place, under a copy of the phone's picture; and from the first moment the clock goes, each is where it should be.
  say(worldAt(0) === 1 && worldAt(1) < 0.001 && placedAt(0) === WHEN.still && placedAt(1) === 1, `${name}: the pieces are not drawn before they are wanted`);

  // Nothing sets off at full speed.
  const across = markAt(WHEN.still, room).x - m.x;
  const jolts = { colour: jolt((t) => floodAt(t, 0), WHEN.flooded, 1), "D across": jolt((t) => markAt(t, room).x, WHEN.slid, Math.abs(across)), wave: jolt(runAt, WHEN.ran, 1), "D's size": 3 * jolt((t) => markAt(t, room).sx, WHEN.slid, m.sx) };
  for (const [what, by] of Object.entries(jolts)) say(by < 0.035, `${name}: the ${what} changes pace too suddenly (${(by * 100).toFixed(1)}% in a frame)`);

  // At rest, every piece, when the finished name takes over from them.
  const end = markAt(WHEN.still, room);
  say(near(end.x, room.ox + MARK_IN_NAME.x * room.u) && near(end.y, room.oy + MARK_IN_NAME.y * room.u) && near(end.sx, 1, 0.0005), `${name}: the D is not in its place`);
  say(near(runAt(WHEN.still), 1, 0.0005), `${name}: the wave has not finished`);
  say(near(floodAt(WHEN.still, 2), 1, 0.0005), `${name}: the colour has not reached the corners`);
  for (const [what, pose] of Object.entries({ u: letterAt(WHEN.still, WHEN.u, room), r: letterAt(WHEN.still, WHEN.r, room), pin: pinAt(WHEN.still, room), dot: dotAt(WHEN.still), bar: barAt(WHEN.still, room) }))
    say(near(pose.x, 0, 0.3) && near(pose.y, 0, 0.3) && near(pose.sx, 1, 0.01) && near(pose.sy, 1, 0.01) && near(pose.turn, 0, 0.2) && pose.show === 1, `${name}: ${what} is not at rest (${JSON.stringify(pose)})`);
  say(ringAt(WHEN.still).show === 0, `${name}: the ring is still going`);
  const before = enterAt(WHEN.still, room);
  say(near(before.s, 1) && near(before.x, room.ox + HOLE.x * room.u) && near(before.y, room.oy + HOLE.y * room.u) && before.plug === 1, `${name}: the finished name is not where the pieces leave it`);
  // And it stays there until the step back, which is where it waits for the app behind.
  for (let t = WHEN.still; t <= WHEN.back; t += 10) if (JSON.stringify(enterAt(t, room)) !== JSON.stringify(before)) { say(false, `${name}: the name moves at ${t}, before the step back`); break; }

  // On the screen, all of it, with room at the sides.
  say(room.ox + NAME.x0 * room.u >= 15 && room.ox + NAME.x1 * room.u <= w - 15, `${name}: the name does not fit`);

  // Through, past the furthest corner, and the sheets well outside by then.
  const gone = enterAt(WHEN.end, room);
  const corner = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - gone.x, y - gone.y)));
  say(HOLE.r * room.u * gone.s > corner, `${name}: the hole ends ${HOLE.r * room.u * gone.s} points across its middle, and the corner is ${corner} away`);

  // Never a number that is not one, and never smaller than before once it is on the way in.
  let last = 0;
  for (let t = 0; t <= WHEN.end; t += 4) {
    const all = [markAt(t, room), letterAt(t, WHEN.u, room), letterAt(t, WHEN.r, room), pinAt(t, room), dotAt(t), barAt(t, room), ringAt(t), enterAt(t, room)].flatMap((p) => Object.values(p));
    if (all.some((v) => !Number.isFinite(v))) { say(false, `${name}: not a number at ${t}`); break; }
    const g = enterAt(t, room);
    if (t >= WHEN.enter && g.s < last) { say(false, `${name}: it backs away at ${t}`); break; }
    last = g.s;
  }
  for (let t = 0; t <= WHEN.ran; t += 20) if (/NaN|undefined|e-/.test(shapeAt(WAVE_FROM, WAVE_TO, runAt(t)))) { say(false, `${name}: the wave cannot be drawn at ${t}`); break; }
  console.log(`${wrong === was ? "ok   " : "WRONG"} ${name}, ${w} by ${h}: the name ${Math.round((NAME.x1 - NAME.x0) * room.u)} points wide, the way in ${Math.round(room.through)} times`);
}

// The sheets behind the finished name meet behind the pin: outside its hole, inside its edge.
const gap = Number(opening.match(/const GAP = (\d+)/)?.[1]);
const edge = Math.min(HOLE.x - PIN_BOX.x0, PIN_BOX.x1 - HOLE.x, HOLE.y - PIN_BOX.y0);
say(gap > HOLE.r + 4 && Math.hypot(gap, gap) < edge - 4, `the sheets leave a square of ${gap}, which the pin (hole ${HOLE.r}, edge ${edge}) does not hide`);

console.log(wrong ? `${wrong} wrong` : `All right: ${WHEN.end / 1000} seconds, of which the name is whole and still for ${(WHEN.back - WHEN.still) / 1000} at least.`);
process.exit(wrong ? 1 : 0);
