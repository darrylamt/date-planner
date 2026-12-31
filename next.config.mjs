/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "*.supabase.co" },
      // Gaderin's posters (scripts/scrape-gaderin.ts). Without this the image
      // service answered 400 and every imported event showed a broken picture.
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
    /*
     * A small version is kept for a month, not an hour (31 Dec 2026): the app
     * asks for them too now (mobile/src/lib/smallPicture.ts), and each remake
     * reads the full picture from Supabase again. Every upload gets an address
     * of its own, so a kept one is never out of date.
     */
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },

  /*
   * The consumer web is gone: planning happens in the app, and this site keeps
   * only shared plans and the admin.
   *
   * Redirects rather than deletions, because these paths are in browser
   * histories and in at least one round of shared links. A 404 tells somebody
   * the product is broken; landing on the page that hands them the app tells
   * them where it went. Permanent, because it is.
   */
  async redirects() {
    return [
      { source: "/plan/new", destination: "/get", permanent: true },
      { source: "/plan/example", destination: "/get", permanent: true },
      { source: "/plans", destination: "/get", permanent: true },
      // The admin's three report pages became one Inbox (27 Dec 2026).
      { source: "/admin/reports", destination: "/admin/inbox", permanent: false },
      { source: "/admin/issues", destination: "/admin/inbox", permanent: false },
      { source: "/admin/groups", destination: "/admin/inbox", permanent: false },
      // Three lists of menus became one, and each menu its own page.
      { source: "/admin/menus", destination: "/admin/menu?show=few", permanent: false },
      { source: "/admin/prices", has: [{ type: "query", key: "venue", value: "(?<venue>.+)" }], destination: "/admin/menu/:venue", permanent: false },
      { source: "/admin/prices", destination: "/admin/menu?show=old", permanent: false },
    ];
  },
};

export default nextConfig;
