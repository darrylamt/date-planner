import { deflateSync } from "zlib";
import React from "react";
import { ImageResponse } from "next/og";
import { OG_WORDMARK } from "./brandImages";
import { fitText, lineWidth, readFont, type Face, type Fitted } from "./textFit";

/*
 * Flyers for Instagram and the WhatsApp Channel (owner, 15 Nov 2026), drawn
 * by one renderer so the weekend post, the lineups and anything the social
 * team makes in the Flyer maker look like one brand.
 *
 * Redrawn 18 Dec 2026 (owner: "make it waaaay better"). Every flyer now has
 * a warm gradient with sunburst rays behind it and a ticket-edged footer, and
 * there are four layouts:
 * - schedule: a run of dates as ribbons with scalloped ends, the date block
 *   swapping sides row by row. The owner's reference was an "Event schedule"
 *   poster; this is Duro!'s own version, in its colours and type.
 * - list: a big two-tone title and a line per date. Kept for long lineups and
 *   menus.
 * - photo: one event or place. Its picture is framed whole above the words,
 *   so an organiser's flyer keeps its lettering uncropped, and the date is a
 *   sticker.
 * - text: an announcement, words only. A "save the date" shows its date as a
 *   calendar page.
 *
 * Pictures are never a URL from the request: the caller resolves a venue or
 * event to its own catalogue photo (socialPosts.ts), so a flyer can only
 * show what Duro! holds.
 *
 * Every line of text is measured with the real font and laid out before it
 * is drawn (textFit.ts): the largest size that fits, a second line where
 * there is room, an ellipsis only at the smallest size. Nothing runs off the
 * card (owner, 22 Nov 2026).
 */

export const FLYER_THEMES = ["rose", "sunset", "night", "gold", "green"] as const;
export const FLYER_FORMATS = ["post", "story", "square"] as const;
export type FlyerTheme = (typeof FLYER_THEMES)[number];
export type FlyerFormat = (typeof FLYER_FORMATS)[number];

export interface FlyerRow {
  /** "20 Nov", "26–27 Dec". */
  date: string;
  title: string;
  /** The day: "Fri", "Sat–Sun". */
  day?: string;
  /** A smaller line under the title: where, the price. */
  sub?: string;
}

export interface FlyerSection {
  /** "NOVEMBER"; blank for none. */
  heading?: string;
  rows: FlyerRow[];
}

interface Common {
  theme: FlyerTheme;
  format: FlyerFormat;
  /** The small line above the title: "Nov – Dec 2026". */
  eyebrow?: string;
  /** The footer's button. */
  cta?: string;
}

/** A lineup's words: drawn as a list, or as a schedule of ribbons. */
interface Lineup {
  title: string;
  title2?: string;
  sections: FlyerSection[];
}

export type FlyerSpec =
  | (Common & Lineup & { layout: "list" })
  | (Common & Lineup & { layout: "schedule" })
  | (Common & { layout: "photo"; title: string; sub?: string; chip?: string; badge?: string; image?: string | null })
  | (Common & { layout: "text"; title: string; title2?: string; body?: string });

export const SIZES: Record<FlyerFormat, { width: number; height: number; label: string }> = {
  post: { width: 1080, height: 1350, label: "Post 4:5" },
  story: { width: 1080, height: 1920, label: "Story 9:16" },
  square: { width: 1080, height: 1080, label: "Square" },
};

export { SCHEDULE_ROWS } from "./lineupText";

interface Theme {
  label: string;
  /** The page's colour, flat: what fades are mixed from. */
  bg: string;
  /** The page itself, top left to bottom right. */
  grad: [string, string, string];
  /** The sunburst: its colour and strength. */
  ray: string;
  rayAlpha: number;
  /** Words on the page; the title's second part; smaller words; hairlines. */
  text: string;
  ink: string;
  soft: string;
  rule: string;
  foot: string;
  /** A schedule's ribbons, and the date stub at one end. */
  ribbon: string;
  ribbonText: string;
  ribbonSoft: string;
  stub: string;
  stubText: string;
  /** Stickers, price chips and the footer's button. */
  accent: string;
  accentText: string;
}

export const THEMES: Record<FlyerTheme, Theme> = {
  rose: {
    label: "Duro rose",
    bg: "#E11D48",
    grad: ["#FF5A45", "#E11D48", "#A30F3B"],
    ray: "#FFE7D1",
    rayAlpha: 0.2,
    text: "#FFFFFF",
    ink: "#1A0610",
    soft: "rgba(255,255,255,0.84)",
    rule: "rgba(26,6,16,0.18)",
    foot: "#1A0610",
    ribbon: "#FFF4EA",
    ribbonText: "#1A0610",
    ribbonSoft: "rgba(26,6,16,0.64)",
    stub: "#1A0610",
    stubText: "#FFF4EA",
    accent: "#FFC94D",
    accentText: "#1A0610",
  },
  sunset: {
    label: "Sunset",
    bg: "#F4502F",
    grad: ["#FFB23E", "#FF6A2B", "#E11D48"],
    ray: "#FFF1CF",
    rayAlpha: 0.26,
    text: "#FFF9F1",
    ink: "#2A0A10",
    soft: "rgba(255,249,241,0.88)",
    rule: "rgba(42,10,16,0.18)",
    foot: "#2A0A10",
    ribbon: "#FFF5E8",
    ribbonText: "#2A0A10",
    ribbonSoft: "rgba(42,10,16,0.64)",
    stub: "#2A0A10",
    stubText: "#FFF5E8",
    accent: "#FFD166",
    accentText: "#2A0A10",
  },
  night: {
    label: "Night",
    bg: "#0C0A16",
    grad: ["#3B1563", "#170C2C", "#07060D"],
    ray: "#FF4D7A",
    rayAlpha: 0.22,
    text: "#FFFFFF",
    ink: "#FF4D7A",
    soft: "rgba(255,255,255,0.76)",
    rule: "rgba(255,255,255,0.14)",
    foot: "#000000",
    ribbon: "#FFF4EA",
    ribbonText: "#0C0A16",
    ribbonSoft: "rgba(12,10,22,0.64)",
    stub: "#FF4D7A",
    stubText: "#FFFFFF",
    accent: "#FFB547",
    accentText: "#0C0A16",
  },
  gold: {
    label: "Gold",
    bg: "#F2C14E",
    grad: ["#FFE38F", "#F2C14E", "#E69A2E"],
    ray: "#FFFFFF",
    rayAlpha: 0.34,
    text: "#12100C",
    ink: "#B4232F",
    soft: "rgba(18,16,12,0.76)",
    rule: "rgba(18,16,12,0.18)",
    foot: "#12100C",
    ribbon: "#12100C",
    ribbonText: "#FFF4E2",
    ribbonSoft: "rgba(255,244,226,0.74)",
    stub: "#B4232F",
    stubText: "#FFF4E2",
    accent: "#B4232F",
    accentText: "#FFF4E2",
  },
  green: {
    label: "Green",
    bg: "#1F7A4D",
    grad: ["#35A56B", "#1F7A4D", "#0D452A"],
    ray: "#F2C14E",
    rayAlpha: 0.2,
    text: "#FFFFFF",
    ink: "#F2C14E",
    soft: "rgba(255,255,255,0.84)",
    rule: "rgba(255,255,255,0.16)",
    foot: "#0B2E1D",
    ribbon: "#FFF4EA",
    ribbonText: "#0B2E1D",
    ribbonSoft: "rgba(11,46,29,0.66)",
    stub: "#F2C14E",
    stubText: "#12100C",
    accent: "#F2C14E",
    accentText: "#12100C",
  },
};

/** The brand faces (OFL), from public/fonts/og: the generator's own font has no bold. Measured too (textFit.ts). */
async function fonts(origin: string) {
  const load = async (file: string) => (await fetch(`${origin}/fonts/og/${file}`)).arrayBuffer();
  const [regular, bold, display] = await Promise.all([load("Figtree_400Regular.ttf"), load("Figtree_700Bold.ttf"), load("BricolageGrotesque_800ExtraBold.ttf")]);
  return {
    list: [
      { name: "Figtree", data: regular, weight: 400 as const, style: "normal" as const },
      { name: "Figtree", data: bold, weight: 700 as const, style: "normal" as const },
      { name: "Bricolage", data: display, weight: 800 as const, style: "normal" as const },
    ],
    regular: readFont(regular),
    bold: readFont(bold),
    display: readFont(display),
  };
}

/** The cedi sign is missing from these fonts, so prices read "GHS 50". */
export const cedis = (t: string | undefined | null) => (t ? t.replace(/GH₵\s?/g, "GHS ") : "");
/** "#E11D48" at an opacity, for gradients: the renderer wants rgba, not 8-digit hex. */
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/** Letter spacing as a share of the size, matching what the measuring assumes. */
const DISPLAY_SPACING = -0.027;
const ROW_SPACING = -0.015;
/** Small capitals (months, the date pill) are opened up; the ribbons' titles a touch. */
const CAPS_SPACING = 0.1;
const TITLE_CAPS_SPACING = 0.01;

/**
 * Fitted text, drawn exactly as laid out: one row per line, never wrapped
 * again by the renderer, so nothing can run past the edge.
 */
function Lines({ fit, lineHeight, style, spacing, align }: { fit: Fitted; lineHeight: number; style?: React.CSSProperties; spacing?: number; align?: "flex-start" | "center" | "flex-end" }) {
  return (
    // The renderer refuses a style key that is present but undefined, so optional keys are added only when set.
    <div style={{ display: "flex", flexDirection: "column", fontSize: fit.size, lineHeight, ...(spacing ? { letterSpacing: spacing * fit.size } : {}), ...(align ? { alignItems: align } : {}), ...style }}>
      {fit.lines.map((l, i) => (
        <div key={i} style={{ display: "flex", whiteSpace: "nowrap" }}>
          {l}
        </div>
      ))}
    </div>
  );
}

/** One piece of a PNG file: its length, name, contents and checksum. */
function pngChunk(name: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(name, "latin1"), data]);
  let crc = 0xffffffff;
  for (let i = 0; i < body.length; i++) {
    crc ^= body[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

/**
 * The soft shadow of a rounded shape W by H, to be put first inside it: the
 * fade worked out here and laid down as one small picture, a quarter of the
 * size. A blur (boxShadow) looks the same and took more than half of the
 * drawing, because the renderer blurs a layer the size of the whole flyer
 * (27 Dec 2026).
 */
function SoftShadow({ w, h, r, down, blur, alpha }: { w: number; h: number; r: number; down: number; blur: number; alpha: number }) {
  const k = 4;
  const around = Math.ceil((blur * 1.3) / k) * k;
  const across = Math.ceil((w + around * 2) / k);
  const tall = Math.ceil((h + around * 2) / k);
  const round = Math.min(r, w / 2, h / 2);
  // One line of the picture is a zero, then a grey (black) and a strength for every dot.
  const dots = Buffer.alloc(tall * (1 + across * 2));
  for (let y = 0; y < tall; y++) {
    const qy = Math.abs((y + 0.5) * k - around - h / 2) - h / 2 + round;
    for (let x = 0; x < across; x++) {
      const qx = Math.abs((x + 0.5) * k - around - w / 2) - w / 2 + round;
      const past = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round;
      dots[y * (1 + across * 2) + 2 + x * 2] = Math.round((255 * alpha) / (1 + Math.exp((3.4 * past) / blur)));
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(across, 0);
  head.writeUInt32BE(tall, 4);
  head.set([8, 4, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk("IHDR", head), pngChunk("IDAT", deflateSync(dots)), pngChunk("IEND", Buffer.alloc(0))]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`data:image/png;base64,${png.toString("base64")}`} alt="" width={across * k} height={tall * k} style={{ position: "absolute", left: -around, top: down - around }} />
  );
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const isMonth = (s: string) => MONTHS.includes(s.slice(0, 3).toLowerCase());

/**
 * A row's date as a calendar would show it: "19 Dec" is DEC over 19, "26–27
 * Dec" DEC over 26–27, "30 Dec–2 Jan" DEC–JAN over 30–2. Anything else (a
 * price on a menu, "Any night") is not a date and is drawn as words.
 */
export function calendarDate(s: string): { month: string; day: string } | null {
  const t = s.trim().replace(/\.$/, "");
  let m = t.match(/^(\d{1,2})\s*[–-]\s*(\d{1,2})\s+([A-Za-z]{3,9})$/);
  if (m && isMonth(m[3])) return { month: m[3].slice(0, 3).toUpperCase(), day: `${m[1]}–${m[2]}` };
  m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s*[–-]\s*(\d{1,2})\s+([A-Za-z]{3,9})$/);
  if (m && isMonth(m[2]) && isMonth(m[4])) return { month: `${m[2].slice(0, 3)}–${m[4].slice(0, 3)}`.toUpperCase(), day: `${m[1]}–${m[3]}` };
  m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,9})$/);
  if (m && isMonth(m[2])) return { month: m[2].slice(0, 3).toUpperCase(), day: m[1] };
  return null;
}

/** The date in a photo flyer's badge, "Saturday 19 Dec, 12pm": the sticker's day and month, and the time after it. */
function badgeDate(s: string): { weekday: string; day: string; month: string; rest: string | null } | null {
  const m = s.trim().match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:,\s*(.+))?$/i);
  if (!m || !isMonth(m[3])) return null;
  return { weekday: m[1].toUpperCase(), day: m[2], month: m[3].slice(0, 3).toUpperCase(), rest: m[4]?.trim() || null };
}

interface Picture {
  src: string;
  width: number;
  height: number;
}

/** Width and height from a PNG, JPEG, GIF or WebP's first bytes. */
function imageSize(b: Buffer): { mime: string; width: number; height: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { mime: "image/png", width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString("ascii", 0, 3) === "GIF") return { mime: "image/gif", width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { mime: "image/webp", width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { mime: "image/webp", width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { mime: "image/webp", width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
    }
    return null;
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      // Start of frame (not the Huffman, arithmetic or JPEG-LS markers in that range): the size is in it.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mime: "image/jpeg", height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        i += 2;
        continue;
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

/**
 * The catalogue picture, fetched here once rather than by the renderer, so
 * its shape is known and it can be framed whole: an event's own flyer keeps
 * its lettering instead of being cropped. Kept a day, like the photos.
 */
async function picture(url: string | null | undefined): Promise<Picture | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000), next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const size = imageSize(buf);
    if (!size || !size.width || !size.height) return null;
    return { src: `data:${size.mime};base64,${buf.toString("base64")}`, width: size.width, height: size.height };
  } catch {
    return null;
  }
}

/**
 * The page: the theme's gradient, sunburst rays from one corner fading out
 * across it, and every flat shape on top of them (the band at the foot, the
 * button, a schedule's ribbons), all in the one <svg>.
 *
 * One, because the renderer paints each <svg> as a picture of its own on a
 * layer the size of the whole flyer: a schedule had eleven, and they were
 * most of the time a flyer took (27 Dec 2026: 7.1 s to 2.0 s on this desk).
 */
function Scene({ w, h, t, from, children }: { w: number; h: number; t: Theme; from: "tl" | "tr"; children?: React.ReactNode }) {
  const cx = from === "tr" ? w + 40 : -40;
  const cy = -40;
  const start = from === "tr" ? 90 : 0;
  const R = Math.hypot(w, h) * 1.1;
  const n = 30;
  let d = "";
  for (let k = 0; k < n; k += 2) {
    const a1 = ((start + (k * 90) / n) * Math.PI) / 180;
    const a2 = ((start + ((k + 1) * 90) / n) * Math.PI) / 180;
    d += `M${cx} ${cy}L${(cx + R * Math.cos(a1)).toFixed(1)} ${(cy + R * Math.sin(a1)).toFixed(1)}L${(cx + R * Math.cos(a2)).toFixed(1)} ${(cy + R * Math.sin(a2)).toFixed(1)}Z`;
  }
  // The page's colour, corner to corner: what the renderer drew for "linear-gradient(155deg, …)".
  const lean = Math.atan(Math.tan((25 * Math.PI) / 180) * (w / h));
  const reach = Math.SQRT2 * Math.cos(Math.PI / 4 - lean);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <linearGradient id="page" x1={0} y1={0} x2={Math.sin(lean) * reach} y2={Math.cos(lean) * reach}>
          <stop offset="0" stopColor={t.grad[0]} />
          <stop offset="0.5" stopColor={t.grad[1]} />
          <stop offset="1" stopColor={t.grad[2]} />
        </linearGradient>
        <radialGradient id="rays" cx={cx} cy={cy} r={Math.round(R * 0.72)} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={t.ray} stopOpacity={t.rayAlpha} />
          <stop offset="0.55" stopColor={t.ray} stopOpacity={t.rayAlpha * 0.45} />
          <stop offset="1" stopColor={t.ray} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={w} height={h} fill="url(#page)" />
      <path d={d} fill="url(#rays)" />
      {children}
    </svg>
  );
}

/**
 * A ribbon with scalloped ends, W by H, and its date stub S wide at one end:
 * round bumps a deep down each end, like a ticket.
 */
function ribbonPaths(W: number, H: number, a: number, bumps: number, S: number) {
  const h = H / bumps;
  let right = "";
  let left = "";
  for (let i = 0; i < bumps; i++) right += ` Q ${W + a} ${(i * h + h / 2).toFixed(1)} ${W - a} ${((i + 1) * h).toFixed(1)}`;
  for (let i = bumps - 1; i >= 0; i--) left += ` Q ${-a} ${(i * h + h / 2).toFixed(1)} ${a} ${(i * h).toFixed(1)}`;
  return {
    whole: `M ${a} 0 L ${W - a} 0${right} L ${a} ${H}${left} Z`,
    stubLeft: `M ${a} 0 L ${S} 0 L ${S} ${H} L ${a} ${H}${left} Z`,
    stubRight: `M ${W - S} 0 L ${W - a} 0${right} L ${W - S} ${H} Z`,
  };
}

export async function renderFlyer(spec: FlyerSpec, origin: string): Promise<ImageResponse> {
  const size = SIZES[spec.format] ?? SIZES.post;
  const t = THEMES[spec.theme] ?? THEMES.rose;
  const sq = spec.format === "square";
  const story = spec.format === "story";
  const pad = 72;
  const across = size.width - pad * 2;
  const footH = sq ? 118 : 134;
  const f = await fonts(origin);
  const display: Face = { metrics: f.display, spacing: DISPLAY_SPACING };
  const bold: Face = { metrics: f.bold };
  const boldTight: Face = { metrics: f.bold, spacing: ROW_SPACING };
  const caps: Face = { metrics: f.bold, spacing: CAPS_SPACING };
  const titleCaps: Face = { metrics: f.bold, spacing: TITLE_CAPS_SPACING };
  const regular: Face = { metrics: f.regular };

  /*
   * The footer: the wordmark and a button, on a dark band whose top edge is
   * scalloped like a ticket's. The band, the button and its arrow are shapes
   * drawn with the page; only the words and the wordmark are laid over them.
   */
  const wordmarkW = 176;
  const cta = fitText(spec.cta || "Plan it on the Duro! app", { face: bold, width: across - wordmarkW - 140, max: sq ? 28 : 30, min: 20 });
  const bandTop = size.height - footH;
  const scallop = 12;
  const scallopStep = 32;
  const buttonH = Math.round(28 + Math.max(30, cta.size * 1.1));
  const buttonMid = bandTop + footH / 2;
  const arrowX = size.width - pad - 22 - 30;
  const buttonX = arrowX - 10 - lineWidth(cta.lines[0] ?? "", cta.size, bold) - 30;
  /** Everything flat, drawn with the page and under every word: the foot here, a schedule's ribbons below. */
  const shapes: React.ReactElement[] = [
    ...Array.from({ length: Math.ceil(size.width / scallopStep) + 1 }, (_, k) => <circle key={`edge-${k}`} cx={k * scallopStep + 6} cy={bandTop + 2} r={scallop} fill={t.foot} />),
    <rect key="band" x={0} y={bandTop} width={size.width} height={footH} fill={t.foot} />,
    <rect key="button" x={buttonX} y={buttonMid - buttonH / 2} width={size.width - pad - buttonX} height={buttonH} rx={buttonH / 2} fill={t.accent} />,
    <path key="arrow" d="M5 12h13M13 6l6 6-6 6" transform={`translate(${arrowX} ${buttonMid - 15}) scale(1.25)`} fill="none" stroke={t.accentText} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />,
  ];
  const footer = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: footH, padding: `0 ${pad}px`, width: "100%" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={OG_WORDMARK} width={wordmarkW} height={64} />
      <Lines fit={cta} lineHeight={1.1} style={{ fontWeight: 700, color: t.accentText, marginRight: size.width - pad - arrowX + 10 }} />
    </div>
  );

  /** Lines there was no room for, told to whoever asked (the Flyer maker says so beside the picture). */
  let leftOff = 0;
  let body: React.ReactElement;

  if (spec.layout === "schedule") {
    const all = spec.sections.flatMap((s) => s.rows).filter((r) => r.title.trim());
    const top = sq ? 56 : story ? 96 : 72;

    // The header: the dates in a pill, then the title in capitals, in two colours.
    const pill = spec.eyebrow ? fitText(spec.eyebrow.toUpperCase(), { face: caps, width: across - 60, max: sq ? 24 : 28, min: 18 }) : null;
    const T1 = spec.title.toUpperCase();
    const T2 = (spec.title2 ?? "").toUpperCase();
    const titleMax = sq ? 112 : story ? 168 : 132;
    const one = fitText(T1, { face: display, width: across, max: titleMax, min: 44 });
    const two = T2 ? fitText(T2, { face: display, width: across, max: titleMax, min: 44 }) : null;
    const ts = Math.min(one.size, two?.size ?? one.size);
    const t1 = fitText(T1, { face: display, width: across, max: ts, min: Math.min(44, ts) });
    const t2 = T2 ? fitText(T2, { face: display, width: across, max: ts, min: Math.min(44, ts) }) : null;
    const pillGap = sq ? 18 : 24;
    const headH = (pill ? Math.round(pill.size * 1.2) + 24 + pillGap : 0) + Math.round(ts * 0.9) * (t2 ? 2 : 1);

    /*
     * The ribbons share what is left, as tall as reads well; when there are
     * more dates than fit at the smallest height, the last ones are left off
     * (the lineups ask for SCHEDULE_ROWS, which always fit).
     */
    const headGap = sq ? 28 : 40;
    const bottom = sq ? 34 : 48;
    const area = size.height - footH - top - headH - headGap - bottom;
    const rowGap = sq ? 12 : story ? 20 : 16;
    const minH = 74;
    const maxH = sq ? 112 : story ? 150 : 128;
    const rows = all.slice(0, Math.max(1, Math.floor((area + rowGap) / (minH + rowGap))));
    const rowH = rows.length ? Math.min(maxH, Math.floor((area - rowGap * (rows.length - 1)) / rows.length)) : minH;
    leftOff = all.length - rows.length;
    // In the middle of what is left, by one sum for the ribbons and the words on them.
    const firstAt = Math.round(top + headH + headGap + (area - rows.length * rowH - rowGap * (rows.length - 1)) / 2);

    const W = size.width - 2 * 48;
    const a = Math.max(9, Math.round(rowH * 0.12));
    const bumps = Math.max(2, Math.round(rowH / 34));
    const S = Math.round(Math.max(140, rowH * 1.3));
    const inset = Math.round(rowH * 0.26);
    const textW = W - S - a - inset * 2;
    const stubW = S - a - 18;
    const paths = ribbonPaths(W, rowH, a, bumps, S);

    const ribbon = (r: FlyerRow, i: number) => {
      const left = i % 2 === 0;
      const side = left ? "flex-start" : "flex-end";
      const cal = calendarDate(r.date);
      const monthSize = Math.round(rowH * 0.16);
      const month = cal ? fitText(cal.month, { face: caps, width: stubW, max: monthSize, min: 11 }) : null;
      const day = cal ? fitText(cal.day, { face: display, width: stubW, max: Math.round(rowH * 0.44), min: 18 }) : null;
      const week = cal && r.day ? fitText(r.day.toUpperCase(), { face: caps, width: stubW, max: Math.round(monthSize * 0.92), min: 10 }) : null;
      const words = cal ? null : fitText(r.date.toUpperCase(), { face: caps, width: stubW, max: Math.round(rowH * 0.19), min: 12, lines: 2, balance: true });

      // The name in capitals, on one line when it fits big enough, else two; the place and price under it.
      const T = r.title.toUpperCase();
      const room = rowH - Math.round(rowH * 0.22);
      const subSize = Math.max(15, Math.min(24, Math.round(rowH * 0.18)));
      const sub = r.sub ? fitText(cedis(r.sub), { face: regular, width: textW, max: subSize, min: 14 }) : null;
      const subH = sub ? Math.round(sub.size * 1.25) + 4 : 0;
      const nameMax = Math.min(40, Math.round(rowH * 0.3));
      let name = fitText(T, { face: titleCaps, width: textW, max: nameMax, min: Math.round(nameMax * 0.78) });
      if (name.cut) {
        const twoMax = Math.min(Math.round(nameMax * 0.86), Math.floor((room - subH) / (2 * 1.04)));
        const twoLines = twoMax >= 15 ? fitText(T, { face: titleCaps, width: textW, max: twoMax, min: 15, lines: 2, balance: true }) : null;
        name = twoLines && !twoLines.cut ? twoLines : fitText(T, { face: titleCaps, width: textW, max: Math.round(nameMax * 0.78), min: 15 });
      }
      const perforation = left ? S + 12 : W - S - 12;
      const y = firstAt + i * (rowH + rowGap);
      shapes.push(
        <g key={`ribbon-${i}`} transform={`translate(48 ${y})`}>
          <path d={paths.whole} fill="#000000" fillOpacity={0.2} transform="translate(0 7)" />
          <path d={paths.whole} fill={t.ribbon} />
          <path d={left ? paths.stubLeft : paths.stubRight} fill={t.stub} />
          <line x1={perforation} y1={12} x2={perforation} y2={rowH - 12} stroke={t.stub} strokeOpacity={0.4} strokeWidth={4} strokeDasharray="0.1 11" strokeLinecap="round" />
        </g>
      );

      return (
        <div key={i} style={{ display: "flex", position: "absolute", left: 48, top: y, width: W, height: rowH }}>
          <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: W, height: rowH, flexDirection: left ? "row" : "row-reverse", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                width: S - a,
                height: rowH,
                color: t.stubText,
                ...(left ? { marginLeft: a } : { marginRight: a }),
              }}
            >
              {cal && month && day ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <Lines fit={month} lineHeight={1.05} spacing={CAPS_SPACING} style={{ fontWeight: 700, opacity: 0.86 }} />
                  <Lines fit={day} lineHeight={0.95} spacing={DISPLAY_SPACING} style={{ fontFamily: "Bricolage" }} />
                  {week ? <Lines fit={week} lineHeight={1.1} spacing={CAPS_SPACING} style={{ fontWeight: 700, opacity: 0.86 }} /> : null}
                </div>
              ) : words ? (
                <Lines fit={words} lineHeight={1.1} spacing={CAPS_SPACING} align="center" style={{ fontWeight: 700 }} />
              ) : null}
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: side,
                width: textW,
                height: rowH,
                ...(left ? { marginLeft: inset + 6 } : { marginRight: inset + 6 }),
              }}
            >
              <Lines fit={name} lineHeight={1.04} spacing={TITLE_CAPS_SPACING} align={side} style={{ fontWeight: 700, color: t.ribbonText }} />
              {sub ? <Lines fit={sub} lineHeight={1.25} align={side} style={{ color: t.ribbonSoft, marginTop: 4 }} /> : null}
            </div>
          </div>
        </div>
      );
    };

    body = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `${top}px ${pad}px 0`, position: "relative" }}>
        {pill ? (
          <div style={{ display: "flex", marginBottom: pillGap }}>
            <div style={{ display: "flex", padding: "12px 24px", borderRadius: 999, background: t.stub, color: t.stubText }}>
              <Lines fit={pill} lineHeight={1.2} spacing={CAPS_SPACING} style={{ fontWeight: 700 }} />
            </div>
          </div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Bricolage" }}>
          <Lines fit={t1} lineHeight={0.9} spacing={DISPLAY_SPACING} style={{ color: t.text }} />
          {t2 ? <Lines fit={t2} lineHeight={0.9} spacing={DISPLAY_SPACING} style={{ color: t.ink }} /> : null}
        </div>
        {rows.map(ribbon)}
      </div>
    );
  } else if (spec.layout === "list") {
    const gap = 0.3; // the space between the two words, in em
    const w2 = spec.title2 ?? "";
    const pill = spec.eyebrow ? fitText(spec.eyebrow.toUpperCase(), { face: caps, width: across - 60, max: 26, min: 18 }) : null;
    const rows = spec.sections.reduce((n, s) => n + s.rows.length, 0);
    const heads = spec.sections.filter((s) => s.heading).length;
    const pillBlock = pill ? Math.round(pill.size * 1.2) + 20 + 20 : 0;

    /*
     * The title: one line in two colours when it fits at a good size, else
     * the two words on two lines at one size, each measured against the page.
     */
    const titleAt = (titleMax: number) => {
      const oneAt = (px: number) => lineWidth(spec.title, px, display) + (w2 ? gap * px + lineWidth(w2, px, display) : 0);
      let oneSize = titleMax;
      while (oneSize > 40 && oneAt(oneSize) > across * 0.98) oneSize -= 2;
      const oneLine = !w2 || oneSize >= titleMax * 0.75;
      const twoMax = Math.round(titleMax * 0.8);
      const twoFirst = fitText(spec.title, { face: display, width: across, max: twoMax, min: 48 });
      const twoSecond = w2 ? fitText(w2, { face: display, width: across, max: twoMax, min: 48 }) : twoFirst;
      const twoSize = Math.min(twoFirst.size, twoSecond.size);
      const titleA = fitText(spec.title, { face: display, width: across, max: twoSize, min: Math.min(48, twoSize) });
      const titleB = w2 ? fitText(w2, { face: display, width: across, max: twoSize, min: Math.min(48, twoSize) }) : null;
      const block = (oneLine ? Math.round(oneSize * 0.95) : Math.round(twoSize * 0.95) * (titleB ? 2 : 1)) + 40;
      // The rows share the height left under the title as drawn, so a long list never runs into the footer.
      const room = size.height - footH - pad - (pad - 20) - pillBlock - block - heads * 46 - (spec.sections.length - 1) * 26 - 8;
      return { oneSize, oneLine, titleA, titleB, room };
    };
    /*
     * A short list grows to fill the page, up to a size that still reads as
     * a list. A long one with places and prices under the names takes a
     * smaller title first, so the rows keep the height those lines need.
     */
    const anySub = spec.sections.some((s) => s.rows.some((r) => r.sub));
    const fullTitle = sq ? 130 : 160;
    let title = titleAt(fullTitle);
    for (let m = fullTitle - 10; anySub && title.room / Math.max(rows, 1) < 78 && m >= (sq ? 80 : 100); m -= 10) title = titleAt(m);
    const { oneSize, oneLine, titleA, titleB, room } = title;
    // More lines than the page holds at the smallest height: the last ones are left off, not run under the foot.
    const holds = Math.max(1, Math.floor(room / 46));
    leftOff = Math.max(0, rows - holds);
    let place = holds;
    const sections = leftOff
      ? spec.sections
          .map((s) => {
            const kept = s.rows.slice(0, place);
            place -= kept.length;
            return { ...s, rows: kept };
          })
          .filter((s) => s.rows.length)
      : spec.sections;
    const rowH = Math.max(46, Math.min(story ? 170 : sq ? 110 : 140, Math.floor(room / Math.max(rows, 1))));
    const withSub = spec.sections.some((s) => s.rows.some((r) => r.sub)) && rowH >= 76;
    const big = Math.round(rowH * (withSub ? 0.4 : 0.48));
    const subMax = Math.round(big * 0.6);
    const dayMax = Math.round(big * 0.62);

    /*
     * Columns sized to what is in them, the widest date and the widest day,
     * but capped: one "26–27 Dec" should not squeeze every name, so a date or
     * day wider than its column is drawn smaller instead.
     */
    const all = spec.sections.flatMap((s) => s.rows);
    const dateCap = Math.round(across * 0.26);
    const dateText = Math.min(dateCap, Math.ceil(Math.max(0, ...all.map((r) => lineWidth(r.date, big, boldTight)))));
    const dateW = dateText + 28;
    const dayCap = Math.round(across * 0.13);
    const dayText = Math.min(dayCap, Math.ceil(Math.max(0, ...all.map((r) => (r.day ? lineWidth(r.day, dayMax, bold) : 0)))));
    const dayW = all.some((r) => r.day) ? dayText + 20 : 0;
    const titleW = across - dateW - dayW;
    const dateFit = (d: string) => fitText(d, { face: boldTight, width: dateText / 0.98, max: big, min: Math.round(big * 0.55) });
    const dayFit = (d: string) => fitText(d, { face: bold, width: dayText / 0.98, max: dayMax, min: Math.round(dayMax * 0.6) });

    const rowText = (r: FlyerRow) => {
      const subBlock = withSub && r.sub ? Math.round(subMax * 1.25) : 0;
      // One line, as large as fits, down to three quarters of the list's size.
      const single = fitText(r.title, { face: boldTight, width: titleW, max: big, min: Math.round(big * 0.78) });
      let title = single;
      if (single.cut) {
        // Two lines when the row has the height for them, else one with an ellipsis.
        const twoLineMax = Math.min(Math.round(big * 0.85), Math.floor((rowH - 10 - subBlock) / (2 * 1.05)));
        const twoLines =
          twoLineMax >= Math.round(big * 0.55)
            ? fitText(r.title, { face: boldTight, width: titleW, max: twoLineMax, min: Math.round(big * 0.55), lines: 2, balance: true })
            : null;
        title = twoLines && !twoLines.cut ? twoLines : fitText(r.title, { face: boldTight, width: titleW, max: Math.round(big * 0.78), min: Math.round(big * 0.66) });
      }
      // The line under it: one line, or two when the row has the height left over, before any ellipsis.
      const titleBlock = title.lines.length * title.size * 1.05;
      const subMin = Math.round(subMax * 0.8);
      const one = withSub && r.sub ? fitText(cedis(r.sub), { face: regular, width: titleW, max: subMax, min: subMin }) : null;
      // Two lines only at a size whose two lines still fit the row's height.
      const twoAt = Math.min(subMax, Math.floor((rowH - 8 - titleBlock) / (2 * 1.2)));
      const two = one?.cut && twoAt >= subMin ? fitText(cedis(r.sub!), { face: regular, width: titleW, max: twoAt, min: subMin, lines: 2 }) : null;
      // Still too long: a little smaller on one line, and only then the ellipsis.
      const small = one?.cut && !(two && !two.cut) ? fitText(cedis(r.sub!), { face: regular, width: titleW, max: subMin, min: Math.round(subMax * 0.7) }) : null;
      const sub = two && !two.cut ? two : small ?? one;
      return { title, sub };
    };

    body = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `${pad}px ${pad}px ${pad - 20}px`, position: "relative" }}>
        {pill ? (
          <div style={{ display: "flex", marginBottom: 20 }}>
            <div style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: t.stub, color: t.stubText }}>
              <Lines fit={pill} lineHeight={1.2} spacing={CAPS_SPACING} style={{ fontWeight: 700 }} />
            </div>
          </div>
        ) : null}
        {oneLine ? (
          <div style={{ display: "flex", fontFamily: "Bricolage", fontSize: oneSize, lineHeight: 0.95, letterSpacing: DISPLAY_SPACING * oneSize, marginBottom: 40, whiteSpace: "nowrap" }}>
            <span style={{ color: t.text }}>{spec.title}</span>
            {w2 ? <span style={{ color: t.ink, marginLeft: Math.round(gap * oneSize) }}>{w2}</span> : null}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Bricolage", marginBottom: 40 }}>
            <Lines fit={titleA} lineHeight={0.95} spacing={DISPLAY_SPACING} style={{ color: t.text }} />
            {titleB ? <Lines fit={titleB} lineHeight={0.95} spacing={DISPLAY_SPACING} style={{ color: t.ink }} /> : null}
          </div>
        )}
        {sections.map((s, si) => (
          <div key={si} style={{ display: "flex", flexDirection: "column", marginTop: si ? 26 : 0 }}>
            {s.heading ? (
              <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 4, color: t.text, marginBottom: 12, whiteSpace: "nowrap" }}>{s.heading.toUpperCase().slice(0, 30)}</div>
            ) : null}
            {s.rows.map((r, ri) => {
              const { title, sub } = rowText(r);
              return (
                <div key={ri} style={{ display: "flex", alignItems: "center", height: rowH, borderBottom: `2px solid ${t.rule}` }}>
                  <div style={{ display: "flex", width: dateW, flexShrink: 0 }}>
                    <Lines fit={dateFit(r.date)} lineHeight={1.05} spacing={ROW_SPACING} style={{ fontWeight: 700, color: t.ink }} />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", width: titleW, flexShrink: 0 }}>
                    <Lines fit={title} lineHeight={1.05} spacing={ROW_SPACING} style={{ fontWeight: 700, color: t.text }} />
                    {sub ? <Lines fit={sub} lineHeight={1.2} style={{ color: t.soft }} /> : null}
                  </div>
                  {dayW ? (
                    <div style={{ display: "flex", width: dayW, flexShrink: 0, justifyContent: "flex-end" }}>
                      {r.day ? <Lines fit={dayFit(r.day)} lineHeight={1.05} style={{ fontWeight: 700, color: t.text }} /> : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  } else if (spec.layout === "photo") {
    /*
     * The words are measured first and the picture takes the height left,
     * in its own shape, so nothing of it is cut off and nothing sits on it.
     */
    const pic = await picture(spec.image);
    const when = spec.badge ? badgeDate(spec.badge) : null;
    const top = sq ? 64 : story ? 120 : 84;
    const bottom = sq ? 40 : story ? 72 : 56;
    const eyebrow = spec.eyebrow ? fitText(spec.eyebrow, { face: bold, width: across - 50, max: sq ? 28 : 32, min: 22 }) : null;
    const titleMax = !pic ? (sq ? 104 : 124) : sq ? 72 : story ? 100 : 86;
    const title = fitText(spec.title, { face: display, width: across, max: titleMax, min: 44, lines: 3, balance: true });
    const sub = spec.sub ? fitText(cedis(spec.sub), { face: regular, width: across, max: sq ? 28 : 32, min: 24, lines: 2, balance: true }) : null;
    const chip = spec.chip ? fitText(cedis(spec.chip), { face: bold, width: across * 0.6, max: sq ? 28 : 32, min: 20 }) : null;
    const time = when?.rest ? fitText(when.rest, { face: bold, width: across * 0.3, max: sq ? 28 : 32, min: 20 }) : null;
    const badge = spec.badge && !when ? fitText(spec.badge, { face: bold, width: across * 0.7, max: sq ? 26 : 30, min: 20 }) : null;
    const chipH = chip || time ? Math.round(Math.max(chip?.size ?? 0, time?.size ?? 0) * 1.1) + 32 : 0;
    const textH =
      (eyebrow ? Math.round(eyebrow.size * 1.15) + 12 : 0) +
      Math.round(title.lines.length * title.size * 0.98) +
      (sub ? 14 + Math.round(sub.lines.length * sub.size * 1.25) : 0) +
      (chipH ? 26 + chipH : 0);
    const gap = sq ? 40 : 56;
    const roomH = size.height - footH - top - bottom - gap - textH;
    const ratio = pic ? Math.min(1.9, Math.max(0.66, pic.width / pic.height)) : 1;
    let fw = across;
    let fh = Math.round(across / ratio);
    if (fh > roomH) {
      fh = Math.max(240, roomH);
      fw = Math.min(across, Math.round(fh * ratio));
    }

    // The date as a round sticker, tilted, on the picture's corner.
    const D = sq ? 168 : story ? 228 : 196;
    const sticker = when ? (
      <div style={{ display: "flex", position: "relative", width: D, height: D, transform: "rotate(9deg)" }}>
        <SoftShadow w={D} h={D} r={D / 2} down={16} blur={36} alpha={0.32} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: D, height: D, borderRadius: D / 2, background: t.accent, color: t.accentText }}>
          <div style={{ display: "flex", fontSize: Math.round(D * 0.12), fontWeight: 700, letterSpacing: Math.round(D * 0.012), lineHeight: 1.1 }}>{when.weekday.slice(0, 3)}</div>
          <div style={{ display: "flex", fontFamily: "Bricolage", fontSize: Math.round(D * 0.4), lineHeight: 0.92, letterSpacing: DISPLAY_SPACING * D * 0.4 }}>{when.day}</div>
          <div style={{ display: "flex", fontSize: Math.round(D * 0.12), fontWeight: 700, letterSpacing: Math.round(D * 0.012), lineHeight: 1.1 }}>{when.month}</div>
        </div>
      </div>
    ) : null;
    const badgePill = badge ? (
      <div style={{ display: "flex", position: "relative", transform: "rotate(-4deg)" }}>
        <SoftShadow w={lineWidth(badge.lines[0] ?? "", badge.size, bold) + 52} h={badge.size * 1.1 + 28} r={999} down={12} blur={28} alpha={0.28} />
        <div style={{ display: "flex", padding: "14px 26px", borderRadius: 999, background: t.accent, color: t.accentText, fontWeight: 700 }}>
          <Lines fit={badge} lineHeight={1.1} />
        </div>
      </div>
    ) : null;

    body = (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: pic ? "space-between" : "center", flex: 1, padding: `${top}px ${pad}px ${bottom}px`, position: "relative" }}>
        {pic ? (
          <div style={{ display: "flex", justifyContent: "center", width: across }}>
            <div style={{ display: "flex", position: "relative", width: fw, height: fh }}>
              <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: fw, height: fh, transform: "rotate(-2deg)" }}>
                <SoftShadow w={fw} h={fh} r={30} down={30} blur={70} alpha={0.38} />
                <div style={{ display: "flex", width: fw, height: fh, borderRadius: 30, overflow: "hidden", border: "8px solid #FFF7EE", background: "#FFF7EE" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pic.src} alt="" width={fw - 16} height={fh - 16} style={{ width: fw - 16, height: fh - 16, objectFit: "cover", borderRadius: 22 }} />
                </div>
              </div>
              {sticker ? <div style={{ display: "flex", position: "absolute", right: -Math.round(D * (fw > across - 40 ? 0.2 : 0.3)), top: -Math.round(D * 0.34) }}>{sticker}</div> : null}
              {badgePill ? <div style={{ display: "flex", position: "absolute", left: -18, top: -26 }}>{badgePill}</div> : null}
            </div>
          </div>
        ) : sticker || badgePill ? (
          <div style={{ display: "flex", marginBottom: sq ? 36 : 56 }}>{sticker ?? badgePill}</div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column" }}>
          {eyebrow ? (
            <div style={{ display: "flex", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", width: 34, height: 8, borderRadius: 4, background: t.accent, marginRight: 14 }} />
              <Lines fit={eyebrow} lineHeight={1.15} style={{ fontWeight: 700, color: t.text }} />
            </div>
          ) : null}
          <Lines fit={title} lineHeight={0.98} spacing={DISPLAY_SPACING} style={{ fontFamily: "Bricolage", color: t.text }} />
          {sub ? <Lines fit={sub} lineHeight={1.25} style={{ color: t.soft, marginTop: 14 }} /> : null}
          {chip || time ? (
            <div style={{ display: "flex", alignItems: "center", marginTop: 26 }}>
              {chip ? (
                <div style={{ display: "flex", padding: "16px 30px", borderRadius: 999, background: t.accent, color: t.accentText, fontWeight: 700, marginRight: 14 }}>
                  <Lines fit={chip} lineHeight={1.1} />
                </div>
              ) : null}
              {time ? (
                <div style={{ display: "flex", padding: "13px 27px", borderRadius: 999, border: `3px solid ${rgba(t.text, 0.85)}`, color: t.text, fontWeight: 700 }}>
                  <Lines fit={time} lineHeight={1.1} />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  } else {
    const cal = calendarDate(spec.title);
    const pill = spec.eyebrow ? fitText(spec.eyebrow.toUpperCase(), { face: caps, width: across - 80, max: sq ? 26 : 30, min: 18 }) : null;
    const pillEl = pill ? (
      <div style={{ display: "flex", marginBottom: sq ? 26 : 36 }}>
        <div style={{ display: "flex", position: "relative", transform: "rotate(-3deg)" }}>
          <SoftShadow w={lineWidth(pill.lines[0] ?? "", pill.size, caps) + 56} h={pill.size * 1.2 + 28} r={999} down={12} blur={28} alpha={0.22} />
          <div style={{ display: "flex", padding: "14px 28px", borderRadius: 999, background: t.accent, color: t.accentText }}>
            <Lines fit={pill} lineHeight={1.2} spacing={CAPS_SPACING} style={{ fontWeight: 700 }} />
          </div>
        </div>
      </div>
    ) : null;

    if (cal) {
      /*
       * Save the date: the date as a calendar page, tilted, with its rings,
       * and what it is under it.
       */
      const TW = sq ? 360 : story ? 520 : 440;
      const bandH = Math.round(TW * 0.26);
      const pageH = Math.round(TW * 0.74);
      const month = fitText(cal.month, { face: caps, width: TW - 60, max: Math.round(bandH * 0.5), min: 20 });
      const day = fitText(cal.day, { face: display, width: TW - 60, max: Math.round(pageH * 0.72), min: 60 });
      const name = spec.title2 ? fitText(spec.title2, { face: display, width: across, max: sq ? 80 : story ? 112 : 96, min: 44, lines: 3, balance: true }) : null;
      const words = spec.body ? fitText(cedis(spec.body), { face: regular, width: across, max: sq ? 30 : 36, min: 24, lines: 2, balance: true }) : null;
      const ring = (x: number) => <div style={{ display: "flex", position: "absolute", left: x, top: -22, width: 22, height: 54, borderRadius: 11, background: t.ink, border: `4px solid ${t.ribbon}` }} />;
      body = (
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: `${pad}px ${pad}px ${pad - 10}px`, position: "relative" }}>
          {pillEl}
          <div style={{ display: "flex", position: "relative", marginLeft: 8, marginBottom: sq ? 40 : 56, width: TW, height: bandH + pageH, transform: "rotate(-4deg)" }}>
            <SoftShadow w={TW} h={bandH + pageH} r={30} down={30} blur={70} alpha={0.35} />
            <div style={{ display: "flex", flexDirection: "column", width: TW, borderRadius: 30, overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: bandH, background: t.stub, color: t.stubText }}>
                <Lines fit={month} lineHeight={1.1} spacing={CAPS_SPACING} style={{ fontWeight: 700 }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: pageH, background: t.ribbon, color: t.ribbonText }}>
                <Lines fit={day} lineHeight={0.9} spacing={DISPLAY_SPACING} style={{ fontFamily: "Bricolage" }} />
              </div>
            </div>
            {ring(Math.round(TW * 0.24))}
            {ring(Math.round(TW * 0.72))}
          </div>
          {name ? <Lines fit={name} lineHeight={0.98} spacing={DISPLAY_SPACING} style={{ fontFamily: "Bricolage", color: t.text }} /> : null}
          {words ? <Lines fit={words} lineHeight={1.3} style={{ color: t.soft, marginTop: 22 }} /> : null}
        </div>
      );
    } else {
      const big = (spec.title + (spec.title2 ?? "")).length > 24 ? 112 : 150;
      // Both title lines at one size: the size the longer one needs.
      const a = fitText(spec.title, { face: display, width: across, max: big, min: 56, lines: 2, balance: true });
      const b = spec.title2 ? fitText(spec.title2, { face: display, width: across, max: big, min: 56, lines: 2, balance: true }) : null;
      const common = Math.min(a.size, b?.size ?? a.size);
      const titleA = fitText(spec.title, { face: display, width: across, max: common, min: Math.min(56, common), lines: 2, balance: true });
      const titleB = spec.title2 ? fitText(spec.title2, { face: display, width: across, max: common, min: Math.min(56, common), lines: 2, balance: true }) : null;
      const titleLines = titleA.lines.length + (titleB?.lines.length ?? 0);
      // The body gets the height that is left.
      const bodyRoom = size.height - footH - pad * 2 - (pill ? 100 : 0) - titleLines * common * 0.95 - 40;
      const bodyLines = Math.max(2, Math.floor(bodyRoom / (42 * 1.3)));
      const bodyText = spec.body ? fitText(cedis(spec.body), { face: regular, width: Math.min(across, 900), max: 42, min: 30, lines: bodyLines }) : null;
      body = (
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: pad, position: "relative" }}>
          {pillEl}
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Bricolage" }}>
            <Lines fit={titleA} lineHeight={0.95} spacing={DISPLAY_SPACING} style={{ color: t.text }} />
            {titleB ? <Lines fit={titleB} lineHeight={0.95} spacing={DISPLAY_SPACING} style={{ color: t.ink }} /> : null}
          </div>
          {bodyText ? <Lines fit={bodyText} lineHeight={1.3} style={{ color: t.soft, marginTop: 40 }} /> : null}
        </div>
      );
    }
  }

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: t.bg, color: t.text, fontFamily: "Figtree", position: "relative" }}>
        <Scene w={size.width} h={size.height} t={t} from={spec.layout === "text" ? "tr" : "tl"}>
          {shapes}
        </Scene>
        {body}
        {footer}
      </div>
    ),
    { width: size.width, height: size.height, fonts: f.list, headers: { "x-left-off": String(leftOff) } }
  );
}
