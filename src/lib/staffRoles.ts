/**
 * The staff roles (0095) as plain values, safe in the browser. The access
 * checks that use them are in staff.ts, which is server-only.
 */
export const STAFF_ROLES = ["photos", "menus", "events", "stays", "social"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABEL: Record<StaffRole, string> = {
  photos: "Photos",
  menus: "Menus & prices",
  events: "Events",
  stays: "Stays",
  social: "Social media",
};

/** What each may change, said on the Team page behind the "?". The rules themselves are the database's (0095, 0099, 0101, 0114). */
export const ROLE_BLURB: Record<StaffRole, string> = {
  photos: "pictures of venues and events.",
  menus: "dishes, prices, menu imports and cuisines.",
  events: "events and activities, and the Gaderin list.",
  stays: "hotels and their rooms, destinations, and how to get there.",
  social: "the weekend post and flyers. Changes nothing in the catalogue.",
};


/** Where each role starts when they sign in. */
export const ROLE_HOME: Record<StaffRole, string> = {
  photos: "/admin/photos",
  menus: "/admin/menu",
  events: "/admin/events",
  stays: "/admin/stays",
  social: "/admin/social",
};

/** Staff usernames sign in as an address on a domain that cannot receive mail. */
export const STAFF_EMAIL_DOMAIN = "staff.aduro.invalid";
export const staffEmail = (username: string) => `${username.trim().toLowerCase()}@${STAFF_EMAIL_DOMAIN}`;
