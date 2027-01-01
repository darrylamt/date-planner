/*
 * A smaller version of a picture (31 Dec 2026). The posters in one
 * answer about New Year came to 11 MB at full size, one of them 3 MB, to be
 * drawn 48 points wide. The website makes small ones, a few KB each, and keeps
 * them for a month.
 *
 * Only for the addresses it is allowed to read (next.config.mjs), which are
 * where our pictures are. Any other is used as it is.
 */
const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const READS = /^https:\/\/([a-z0-9-]+\.supabase\.co|res\.cloudinary\.com|images\.unsplash\.com)\//i;

/**
 * The widths, in pixels, are ones the website makes: 128 for about 48 points, 256 for about 90, 640 for a poster
 * on Home, 1080 for a card most of the screen wide, 1920 for the whole screen.
 */
export function smallPicture(url: string, width: 128 | 256 | 384 | 640 | 828 | 1080 | 1920): string {
  return BASE && READS.test(url) ? `${BASE}/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75` : url;
}
