import { SITE_URL } from "./site";
import type { Sky } from "./sky";
import { readFont, type Face } from "./textFit";

/**
 * What the pictures drawn for a shared link have in common: a plan's
 * (/p/…/opengraph-image) and a bill's (/b/…/opengraph-image).
 *
 * A link sent in a chat is seen by everybody there and tapped by some, so the
 * picture looks like the page behind it: the site's own two faces, and the
 * sky of each hour.
 */
export const PICTURE = { width: 1200, height: 630 };

/** The skies of components/site/site.css in Daylight: top, bottom, and the ink that reads on both. A chat has no Night to match. */
export const SKY_PAINT: Record<Sky, { from: string; to: string; ink: string }> = {
  dawn: { from: "#f7d9d3", to: "#f4bfa6", ink: "#1b0c12" },
  morning: { from: "#d5e7f5", to: "#ecf0ea", ink: "#1b0c12" },
  midday: { from: "#ffe9a3", to: "#ffd97f", ink: "#1b0c12" },
  afternoon: { from: "#ffd19a", to: "#ffb984", ink: "#1b0c12" },
  sunset: { from: "#ffb08c", to: "#ff8f7e", ink: "#1b0c12" },
  evening: { from: "#b03a5e", to: "#5f2659", ink: "#ffffff" },
  night: { from: "#1d1638", to: "#0d0a1c", ink: "#f5f3ff" },
};

interface Faces {
  /** For ImageResponse. Empty when the files could not be read: it then draws in its own face. */
  list: { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" }[];
  /** For measuring a line before it is drawn (lib/textFit.ts). */
  poster: Face;
  bold: Face;
  /** CSS family names, or the default when there are no files. */
  posterFamily: string;
  textFamily: string;
}

let kept: Faces | null = null;

/** The faces, from our own public/fonts/og (they came from a font CDN, one more thing that could be down). Kept while this server is warm; a failed read is not kept. */
export async function pictureFaces(): Promise<Faces> {
  if (kept) return kept;
  try {
    const load = async (file: string) => {
      const res = await fetch(`${SITE_URL}/fonts/og/${file}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`${file} answered ${res.status}`);
      return res.arrayBuffer();
    };
    const [poster, bold, regular] = await Promise.all([load("BricolageGrotesque_800ExtraBold.ttf"), load("Figtree_700Bold.ttf"), load("Figtree_400Regular.ttf")]);
    kept = {
      list: [
        { name: "Bricolage", data: poster, weight: 800, style: "normal" },
        { name: "Figtree", data: bold, weight: 700, style: "normal" },
        { name: "Figtree", data: regular, weight: 400, style: "normal" },
      ],
      poster: { metrics: readFont(poster), spacing: -0.03 },
      bold: { metrics: readFont(bold) },
      posterFamily: "Bricolage",
      textFamily: "Figtree",
    };
    return kept;
  } catch (e) {
    console.error("share picture: no fonts", e);
    const guess: Face = { metrics: { em: () => 0.62 } };
    return { list: [], poster: guess, bold: guess, posterFamily: "sans-serif", textFamily: "sans-serif" };
  }
}
