import { fold } from "./fold";
import type { LookId } from "./looks";

/*
 * A place's name, written as large as it fits at the top of its page (owner,
 * 1 Jan 2027). Names run from "Vine" to fifty letters, so the size and the
 * breaks are worked out from how wide each letter is, before anything is
 * drawn: measured on the screen instead, a name would be painted once at the
 * wrong size and jump.
 */

/** How wide the letters of each look's display face are, in thousandths of its size: the characters from the space to the tilde, in order. */
const LETTERS: Record<LookId, number[]> = {
  kente: [
    223, 303, 381, 633, 647, 992, 754, 187, 329, 329, 456, 534, 212, 359, 252, 365, 670, 360, 613, 611, 638, 615, 662, 517, 661, 658, 262, 237, 534, 534, 534, 425, 1004, 712, 692, 685, 705, 632, 601, 729, 730, 303, 382, 697,
    509, 955, 790, 725, 654, 726, 688, 658, 579, 733, 682, 1001, 719, 662, 576, 329, 365, 329, 585, 543, 283, 595, 648, 571, 649, 587, 408, 607, 643, 286, 288, 605, 283, 963, 643, 612, 648, 649, 446, 549, 406, 634, 585, 881,
    587, 608, 537, 347, 277, 347, 534,
  ],
  night: [
    199, 313, 527, 617, 622, 827, 640, 309, 344, 344, 532, 647, 320, 436, 305, 357, 655, 399, 597, 627, 645, 614, 630, 551, 631, 630, 305, 313, 647, 647, 647, 530, 998, 714, 628, 719, 694, 580, 552, 728, 713, 247, 537, 657,
    535, 883, 702, 749, 615, 750, 624, 622, 636, 697, 714, 1003, 682, 692, 634, 344, 357, 344, 455, 444, 432, 551, 598, 555, 598, 563, 355, 600, 594, 240, 240, 549, 240, 881, 591, 581, 598, 598, 376, 529, 355, 589, 553, 817,
    541, 553, 539, 439, 341, 439, 647,
  ],
  daylight: [
    221, 272, 405, 626, 683, 833, 734, 212, 339, 339, 419, 574, 248, 417, 248, 536, 703, 470, 665, 662, 670, 686, 638, 551, 684, 643, 315, 315, 552, 556, 552, 602, 981, 750, 710, 745, 723, 628, 609, 751, 724, 310, 637, 705,
    592, 927, 753, 788, 679, 781, 706, 695, 615, 708, 751, 1038, 715, 650, 610, 404, 516, 404, 473, 563, 288, 609, 647, 615, 647, 620, 464, 647, 621, 294, 355, 666, 328, 907, 621, 633, 647, 647, 440, 586, 462, 618, 633, 859,
    671, 603, 598, 414, 304, 414, 523,
  ],
};
/** And the ones with marks on them, or that only some names have. */
const OTHERS: Record<LookId, Record<string, number>> = {
  kente: { "éèêë": 587, "àâ": 595, "ç": 571, "ôö": 612, "îï": 286, "ü": 634, "ñ": 643, "É": 632, "’‘": 219, "–": 545, "®": 701 },
  night: { "éèêë": 563, "àâ": 551, "ç": 555, "ôö": 581, "îï": 240, "ü": 589, "ñ": 591, "É": 580, "’‘": 322, "–": 500, "®": 631 },
  daylight: { "éèêë": 620, "àâ": 609, "ç": 615, "ôö": 633, "îï": 294, "ü": 618, "ñ": 621, "É": 628, "’‘": 261, "–": 597, "®": 653 },
};

/** The letters are set closer than they come, as all our large type is: this much of the size. */
export const TIGHT = 0.035;

/** How wide one letter is, in thousandths of its size. */
export function letter(ch: string, look: LookId): number {
  const code = ch.codePointAt(0)!;
  if (code >= 32 && code <= 126) return LETTERS[look][code - 32];
  // "Hot Yoga" has a flame after it. What joins two of them or colours one takes no room.
  if (code >= 0x1f000 || (code >= 0x2600 && code <= 0x27bf)) return 1250;
  if (code === 0xfe0f || code === 0x200d) return 0;
  for (const set in OTHERS[look]) if (set.includes(ch)) return OTHERS[look][set];
  // Chinese and Japanese are as wide as they are tall. One place has its name in them. The long dash, in an event's name, is too.
  return code >= 0x2e80 || ch === "—" ? 1000 : 640;
}

/** How wide a line is, at a size of one. */
const wide = (line: string, look: LookId) => [...line].reduce((sum, ch) => sum + letter(ch, look) / 1000 - TIGHT, 0);

/** The largest size, up to `most`, at which no word of it has to be broken in two. For a small card, where the lines fall as they may. */
export function wordSize(text: string, look: LookId, width: number, most: number): number {
  const widest = Math.max(...text.split(/\s+/).map((word) => wide(word, look) + word.length * TIGHT));
  return Math.floor(Math.min(most, (width * 0.97) / Math.max(widest, 0.1)) * 2) / 2;
}

const JOINS = /^(&|\+|and|x)$/i;
const SMALL = /^(the|a|an|of|by|at|in|on|de|du|la|le|el)$/i;
const DASH = /^[-–—|•:]$/;

/** How well a name reads broken like this: 1 when nothing hangs at the end of a line, and less for each that does. */
function reads(lines: string[]): number {
  let marks = 1;
  lines.forEach((line, i) => {
    const words = line.split(" ");
    const first = words[0];
    const last = words[words.length - 1];
    if (i && (JOINS.test(first) || DASH.test(first))) marks *= 0.7;
    if (i < lines.length - 1) {
      if (JOINS.test(last) || SMALL.test(last)) marks *= 0.84;
      if (/\S-$/.test(last)) marks *= 0.93;
    }
  });
  return marks;
}

export interface Fitted {
  /** Broken where it should break. */
  text: string;
  size: number;
  lines: number;
}

/** The name on as many lines as make it largest, one sooner than two and two sooner than three. */
export function fitName(name: string, look: LookId, width: number, most: number): Fitted {
  // A line may end after a space or after a hyphen inside a word.
  const parts = name.trim().replace(/\s+/g, " ").match(/[^\s-]+-(?=\S)|[^\s-][^\s]*?-(?=[^\s-])|\S+\s?/g) ?? [name];
  const best: Record<"short" | "three", (Fitted & { score: number }) | null> = { short: null, three: null };
  const breaks = (from: number, lines: string[]) => {
    if (from === parts.length) {
      const room = (width * 0.985) / Math.max(...lines.map((l) => wide(l, look)));
      const size = Math.min(most, room);
      // Between two that fit equally, the more even.
      const score = size * reads(lines) * (lines.length === 1 ? 1.08 : 1) + Math.min(room, most * 2) * 0.01;
      const which = lines.length === 3 ? "three" : "short";
      if (!best[which] || score > best[which].score) best[which] = { text: lines.join("\n"), size: Math.floor(size * 2) / 2, lines: lines.length, score };
      return;
    }
    if (lines.length === 3) return;
    for (let to = from + 1; to <= parts.length; to++) {
      if (lines.length === 2 && to < parts.length) continue;
      // "Noble House -" is "Noble House" when what follows is on the next line.
      const line = parts.slice(from, to).join("").trim();
      breaks(to, [...lines, to < parts.length ? line.replace(/\s+[-–—|•]$/, "") : line]);
    }
  };
  breaks(0, []);
  // Three lines cover a good deal of the photo: for a name two of them would make small.
  const { short, three } = best;
  const found = short && (!three || short.size >= 38 || three.score * 0.8 <= short.score) ? short : (three ?? short)!;
  return { text: found.text, size: found.size, lines: found.lines };
}

/** "Snowman - Osu", under "Dessert in Osu", says Osu twice: the name without its branch. */
export function withoutBranch(name: string, ...where: (string | null | undefined)[]): string {
  const m = /^(.{3,}?)\s+[-–|]\s+([^-–|]+)$/.exec(name) ?? /^(.{3,}?)\s*\(([^)]+)\)$/.exec(name);
  if (!m) return name;
  // "Pit Stop Labone" is where in Labone, so it stays.
  const branch = fold(m[2]).replace(/\b(branch|outlet)\b/g, "").trim();
  return where.some((w) => w && (branch === fold(w) || fold(w).startsWith(`${branch} `))) ? m[1] : name;
}
