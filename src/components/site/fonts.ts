import { Bricolage_Grotesque } from "next/font/google";

/**
 * The website's headline face: Bricolage with its width axis, set at its
 * narrowest and heaviest (site.css). Kept apart from the one in app/layout.tsx
 * so the admin and the portals never download this file (but for the preview
 * of a menu page, components/venue/MenuStyleEditor), and the site never
 * downloads theirs. No fallback made to its measure: Next can only shape
 * Arial, which is far wider, so the narrow faces phones already have stand in
 * until it arrives (the --poster list in site.css).
 */
export const poster = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-poster",
  display: "swap",
  adjustFontFallback: false,
});
