/*
 * A venue's menu page look (0111): logo, cover, light or dark, an accent.
 * Shared by the public page, the venue portal and the admin.
 *
 * The lettering is ours on every page (owner, 28 Dec 2026: "don't allow
 * change of font for venue pages. uniform is better"). A venue could choose
 * two fonts until then: heading_font and body_font are still columns of
 * venue_menu_style, and nothing reads or writes them.
 */

export type MenuStyle = {
  logo_url: string | null;
  cover_url: string | null;
  theme: "light" | "dark";
  accent: string;
};

/** The columns of venue_menu_style behind it. */
export const STYLE_COLUMNS = "theme, accent, logo_url, cover_url";
/** What a venue's menu page is kept under, at whichever address: api/venue/look renews it when the look is saved. */
export const lookTag = (venueId: string) => `menu-page-${venueId.toLowerCase()}`;

export const DEFAULT_STYLE: MenuStyle = {
  logo_url: null,
  cover_url: null,
  theme: "light",
  accent: "#C2410C",
};

/** Accent colours offered first; any other is a colour picker away. */
export const ACCENTS = ["#C2410C", "#B45309", "#9F1239", "#BE185D", "#7C3AED", "#1D4ED8", "#0F766E", "#15803D", "#0B5A3E", "#1F2937"];

export const validHex = (s: string | null | undefined) => (s && /^#[0-9A-Fa-f]{6}$/.test(s) ? s : null);

/** The page's colours for a theme and an accent. */
export function palette(style: MenuStyle) {
  const light = style.theme === "light";
  return {
    bg: light ? "#FAF6F1" : "#140D10",
    surface: light ? "#FFFFFF" : "#21161B",
    ink: light ? "#24170F" : "#F6ECEF",
    muted: light ? "#7A6A5E" : "#B8A3AC",
    line: light ? "#EADFD3" : "#3A2A31",
    accent: style.accent,
    onAccent: "#FFFFFF",
  };
}
