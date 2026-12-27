import type { AdminCounts } from "@/lib/adminCounts";
import type { IconName } from "./AdminIcon";
import type { StaffRole } from "@/lib/staffRoles";

/**
 * Every place in the admin, once (redesigned 27 Dec 2026, owner: "redesign
 * the admin totally, its tabs etc, make things understandable, and not too
 * many sub texts").
 *
 * It was 43 links down one side, in eight groups, with two different pages
 * called Menus. Now ten sections named for what is in them, and a section's
 * pages are the tabs along its top. The sidebar, the tabs, the search, the
 * phone's bars and the "?" are all drawn from this list.
 *
 * `help` is the only place a page is explained: a sentence or three behind
 * the "?", so no page has to open with a paragraph.
 */
export type Counts = Partial<AdminCounts>;

export interface AdminPage {
  href: string;
  /** The tab: as short as it can be and still say what is behind it. */
  label: string;
  icon: IconName;
  /** How many are waiting on this page. */
  badge?: (c: Counts) => number;
  /** Somebody is waiting on an answer, rather than work piling up. */
  urgent?: (c: Counts) => boolean;
  /** Other words someone might type to find it. */
  keywords?: string;
  /** Staff roles that may open it (0095). Absent: full admins only. */
  roles?: StaffRole[];
  /** What the "?" says. */
  help?: string;
  /** Opened from a button, not a tab. The search still finds it. */
  button?: boolean;
}

export interface AdminSection {
  id: string;
  label: string;
  icon: IconName;
  pages: AdminPage[];
}

/** Everything with a person at the other end of it. */
export const inboxCount = (c: Counts) =>
  (c.openReports ?? 0) + (c.openIssues ?? 0) + (c.reviewsWaiting ?? 0) + (c.groupReports ?? 0) + (c.phonesReported ?? 0) + (c.vendorApplications ?? 0);

const always = () => true;

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    id: "today",
    label: "Today",
    icon: "home",
    pages: [{ href: "/admin", label: "Today", icon: "home", keywords: "dashboard home overview to do" }],
  },
  {
    id: "inbox",
    label: "Inbox",
    icon: "inbox",
    pages: [
      {
        href: "/admin/inbox",
        label: "Waiting",
        icon: "inbox",
        badge: inboxCount,
        urgent: always,
        keywords: "reports problems bugs closed wrong group chat abuse moderation applications",
        help: "Everything somebody is waiting on, in one place. Answer reported group messages within a day: Apple expects it.",
      },
      {
        href: "/admin/reviews",
        label: "Reviews",
        icon: "star",
        badge: (c) => c.reviewsWaiting ?? 0,
        urgent: always,
        keywords: "would go back reported held moderation",
        help: "What people wrote about places. Show the fair ones and remove the rest. Three reports hide a review until you look at it.",
      },
      {
        href: "/admin/reservations",
        label: "Reservations",
        icon: "bookmark",
        keywords: "bookings tables",
        help: "Tables people asked for. They message or ring the place themselves, so this is only a record: changing one here tells nobody.",
      },
    ],
  },
  {
    id: "venues",
    label: "Venues",
    icon: "store",
    pages: [
      {
        href: "/admin/venues",
        label: "All venues",
        icon: "store",
        keywords: "restaurants places bars",
        help: "Every place Duro! knows. One with no price is left out of plans.",
      },
      {
        href: "/admin/photos",
        label: "Photos",
        icon: "camera",
        keywords: "pictures images gallery cover poster",
        roles: ["photos"],
        help: "Each venue needs a cover and three more pictures, each event a poster. Real photos of the place only. “Do first” marks the 50 places in the most plans that have no cover.",
      },
      {
        href: "/admin/phones",
        label: "Phone numbers",
        icon: "phone",
        badge: (c) => (c.phonesPending ?? 0) + (c.phonesReported ?? 0),
        urgent: (c) => (c.phonesReported ?? 0) > 0,
        keywords: "numbers approve whatsapp",
        help: "The app dials these under our name, and scammers swap numbers. Check each one against the venue's own website or Instagram, never a directory.",
      },
      {
        href: "/admin/areas",
        label: "Areas",
        icon: "map",
        keywords: "neighbourhoods towns",
        help: "The neighbourhoods people choose from. The app shows one once it has places that can go in plans, in a town where a plan can be made.",
      },
      {
        href: "/admin/areas/check",
        label: "Map pins",
        icon: "pin",
        keywords: "wrong area misfiled location far away",
        help: "Places pinned more than 8 km from the middle of their area, so either the area or the pin is wrong, and places with no pin. A place's events move with it.",
      },
      {
        href: "/admin/discover",
        label: "Find new",
        icon: "compass",
        keywords: "google discover search",
        help: "Searches Google for places we don't have yet. Leave the area empty to search the whole town. A new place joins plans once its menu is in.",
      },
      { href: "/admin/venues/new", label: "Add a venue", icon: "plus", keywords: "new create place", button: true },
    ],
  },
  {
    id: "menus",
    label: "Menus & prices",
    icon: "list",
    pages: [
      {
        href: "/admin/menu",
        label: "Menus",
        icon: "list",
        keywords: "dishes prices edit bulk few thin stale old drinks",
        roles: ["menus"],
        help: "Every dish at its real price, as the menu prints it. The shortest menus come first: with under five dishes, everybody in a group is served the same thing. Old prices are ones nobody has touched for 90 days.",
      },
      {
        href: "/admin/unpriced",
        label: "No price",
        icon: "tag",
        badge: (c) => c.unpriced ?? 0,
        keywords: "unpriced missing",
        roles: ["menus"],
        help: "Left out of plans because we don't know what they cost. Add the menu of a place to eat, or what one person pays anywhere else. If that varies, type both prices and plans use the higher one. “Used in plans” are the ones people already get at an estimate, so do those first.",
      },
      {
        href: "/admin/kitchens",
        label: "Cuisines",
        icon: "chef",
        keywords: "kitchens korean ghanaian italian food",
        roles: ["menus"],
        help: "What kind of food each place serves, so somebody asking for Korean finds it. Leave it empty if you don't know.",
      },
      {
        href: "/admin/import",
        label: "Import",
        icon: "upload",
        keywords: "csv menu photo reader gemini spreadsheet",
        roles: ["menus"],
        help: "Add many venues or dishes at once from a file or a photo of a menu. Nothing is saved until you have checked it.",
      },
      {
        href: "/admin/meals",
        label: "Meal check",
        icon: "check",
        keywords: "meal quality food drinks dessert breakfast report",
        roles: ["menus"],
        help: "Real plans checked for meals that make sense: something to drink, no breakfast at dinner, one dessert, nothing twice. The team's own plans are left out.",
      },
    ],
  },
  {
    id: "events",
    label: "Events",
    icon: "calendar",
    pages: [
      {
        href: "/admin/events",
        label: "All events",
        icon: "calendar",
        keywords: "shows concerts add",
        roles: ["events"],
        help: "Everything on, soonest first. An event with no ticket price is left out of a night of events.",
      },
      {
        href: "/admin/listings",
        label: "To approve",
        icon: "ticket",
        badge: (c) => c.listingsWaiting ?? 0,
        keywords: "event listings aya passa tickets ticketing imported",
        roles: ["events"],
        help: "Read every morning from Aya Tickets and passa. Choose the venue and approve it. Nothing goes live until you do.",
      },
      {
        href: "/admin/gaderin",
        label: "Gaderin",
        icon: "sparkles",
        badge: (c) => c.gaderinWaiting ?? 0,
        keywords: "activities workshops",
        roles: ["events"],
        help: "Activities read every night from thegaderin.com. Link each one to its venue and it becomes an event after the next night's read. Linking a switched-off place switches it back on.",
      },
      {
        href: "/admin/events/unplanned",
        label: "Not in plans",
        icon: "alert",
        badge: (c) => c.eventsUnplanned ?? 0,
        keywords: "events without plans unplanned no price no venue ticket",
        roles: ["events"],
        help: "The next 30 days: first the events no plan can use and what to fix, then the ones no plan has used yet.",
      },
      { href: "/admin/events/new", label: "Add an event", icon: "plus", keywords: "new create poster flyer", roles: ["events"], button: true },
    ],
  },
  {
    // Trips within Ghana (0101), and getting around once there.
    id: "trips",
    label: "Trips",
    icon: "compass",
    pages: [
      {
        href: "/admin/trips",
        label: "Destinations",
        icon: "compass",
        keywords: "travel towns regions volta cape coast",
        roles: ["stays"],
        help: "Ready means a stay with a price, a way to get there and at least six places to go. The rest can still be day trips from a ready town nearby.",
      },
      {
        href: "/admin/stays",
        label: "Stays",
        icon: "bed",
        keywords: "hotels guesthouses lodges rooms rates sleep",
        roles: ["stays"],
        help: "Hotels, guesthouses and lodges, with their rooms and what a night costs.",
      },
      {
        href: "/admin/stays/find",
        label: "Find stays",
        icon: "search",
        keywords: "hotels guesthouses lodges google discover",
        roles: ["stays"],
        help: "Searches Google for places to stay near a destination. Google never has the rates: ask the place.",
      },
      {
        href: "/admin/trips/routes",
        label: "Getting there",
        icon: "bus",
        keywords: "intercity buses flights vip stc fares ways",
        roles: ["stays"],
        help: "Buses, trotros and flights between towns. Leave a fare empty when nobody knows it.",
      },
      {
        href: "/admin/getting-around",
        label: "Trotros",
        icon: "map",
        keywords: "getting around transit routes stations taxi car rental",
        help: "How to reach a place without knowing the city: stations, trotro routes, what to tell a driver, and cars to rent.",
      },
      { href: "/admin/trips/new", label: "Add a destination", icon: "plus", roles: ["stays"], button: true },
      { href: "/admin/stays/new", label: "Add a stay", icon: "plus", keywords: "hotel", roles: ["stays"], button: true },
    ],
  },
  {
    id: "shops",
    label: "Cakes & flowers",
    icon: "gift",
    pages: [
      {
        href: "/admin/gifts",
        label: "Products",
        icon: "gift",
        keywords: "add-ons gifts flowers cakes",
        help: "What people can pick up on the way to a plan. The notice a shop needs stops a two-day cake being offered for tonight.",
      },
      {
        href: "/admin/vendors",
        label: "Shops",
        icon: "bag",
        badge: (c) => c.vendorApplications ?? 0,
        urgent: always,
        keywords: "vendor applications logins",
        help: "Shops apply on the website. Approving one gives it a login to add its own products, which go live at once, so check it first.",
      },
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    icon: "megaphone",
    pages: [
      {
        href: "/admin/featured",
        label: "Featured",
        icon: "star",
        keywords: "shelf promote home screen",
        help: "The shelf on the app's home screen. It fills itself to ten every Monday with places that have everything on file. A place that paid always says “Promoted”.",
      },
      {
        href: "/admin/social",
        label: "Posts",
        icon: "share",
        keywords: "social weekend post lineup instagram whatsapp channel thursday blog",
        roles: ["social"],
        help: "Ready to post. The weekend's goes out on Thursday: all its pictures as one Instagram post, or the first with the WhatsApp text. On a phone, tap a picture, then hold it to save.",
      },
      {
        href: "/admin/social/flyers",
        label: "Flyers",
        icon: "image",
        keywords: "flyer maker poster design instagram story",
        roles: ["social"],
        help: "Pick one event for a poster or several for a schedule, or choose a film or a place. Keep names, dates and prices as Duro! has them.",
      },
      {
        href: "/admin/social/venues",
        label: "Ask venues",
        icon: "store",
        keywords: "venue outreach partners instagram dm bio link portal pro",
        roles: ["social"],
        help: "The offer: three months of Portal Pro free if they put their Duro! menu link in their Instagram bio and repost a flyer once a month. When one agrees, tell the owner to switch Portal Pro on.",
      },
      {
        href: "/admin/poll",
        label: "Name poll",
        icon: "vote",
        keywords: "votes",
        help: "Votes from the public poll at /name. One phone can vote up to three times a day.",
      },
    ],
  },
  {
    id: "numbers",
    label: "Numbers",
    icon: "chart",
    pages: [
      {
        href: "/admin/demand",
        label: "Plans",
        icon: "chart",
        keywords: "demand searches requests insights",
        help: "Every plan people asked for, without names or exact places, and without the team's own tests. “Near me” counts for the closest area. In “What to add next”, only places with a price are counted: plans can't use the rest.",
      },
      {
        href: "/admin/durobot",
        label: "Durobot",
        icon: "chat",
        keywords: "chat ai questions assistant conversations usage",
        help: "What people ask Durobot, in their own words. “Couldn't find” is what to add next: a place, area, dish or event somebody asked for.",
      },
      {
        href: "/admin/pull",
        label: "Kept or swapped",
        icon: "pulse",
        keywords: "pull signals ranking popular",
        help: "Which places people keep in their plans and which they swap out. Saving or sharing a plan is one keep, tapping Book or Get there half, opening the menu or details a quarter. Every night the kept ones move up a little in future plans and the swapped ones down, over the last 90 days, older days counting less.",
      },
      {
        href: "/admin/sharing",
        label: "Shared links",
        icon: "share",
        keywords: "sharing shares bills",
        help: "What happens after somebody shares a plan or a bill, and which pages lead to the App Store. No names are kept. Apple counts the installs itself: App Store Connect, App Analytics, Campaigns.",
      },
    ],
  },
  {
    id: "people",
    label: "People",
    icon: "users",
    pages: [
      {
        href: "/admin/team",
        label: "Team",
        icon: "users",
        keywords: "staff logins roles",
        help: "Logins for people who help. Each one sees only the pages for their job.",
      },
      {
        href: "/admin/team/activity",
        label: "Team changes",
        icon: "clock",
        keywords: "activity log edits staff",
        help: "Every change the team makes, newest first.",
      },
      {
        href: "/admin/planners",
        label: "Event planners",
        icon: "calendar",
        keywords: "planner accounts logins",
        help: "For people who run events with no fixed address. What they add goes live at once, so give a login only to somebody you have checked.",
      },
      {
        href: "/admin/planners/activity",
        label: "Planner changes",
        icon: "clock",
        keywords: "activity log",
        help: "Everything event planners add, change or delete. It goes live without anybody looking first, so look here.",
      },
      {
        href: "/admin/venue-logins",
        label: "Venue logins",
        icon: "key",
        keywords: "portal owners pro",
        help: "A username and password for a venue to look after its own page, at duroplans.com/venue. Portal Pro shows it how people respond to it.",
      },
    ],
  },
];

export interface Access {
  isAdmin: boolean;
  roles: StaffRole[];
}

/** Whether this login may open a page: everything for an admin, their role's pages for staff. */
export const mayOpen = (p: AdminPage, access: Access) => access.isAdmin || Boolean(p.roles?.some((r) => access.roles.includes(r)));

/**
 * The sections this login sees. A section holding one page goes by that
 * page's own name: somebody who only does photos sees Photos, not Venues.
 */
export function sectionsFor(access: Access): AdminSection[] {
  return ADMIN_SECTIONS.map((s) => {
    const pages = s.pages.filter((p) => mayOpen(p, access));
    const tabs = pages.filter((p) => !p.button);
    return tabs.length === 1 && s.pages.length > 1 ? { ...s, label: tabs[0].label, icon: tabs[0].icon, pages } : { ...s, pages };
  }).filter((s) => s.pages.some((p) => !p.button));
}

export const tabsOf = (s: AdminSection) => s.pages.filter((p) => !p.button);

/**
 * Where a path is: its section, and the most specific page that matches, so
 * /admin/planners/activity lights up alone and a venue's own page belongs to
 * All venues. Today matches only itself.
 */
export function placeOf(pathname: string, sections: AdminSection[] = ADMIN_SECTIONS): { section: AdminSection; page: AdminPage } | null {
  let best: { section: AdminSection; page: AdminPage } | null = null;
  for (const section of sections)
    for (const page of section.pages) {
      const hit = pathname === page.href || (page.href !== "/admin" && pathname.startsWith(`${page.href}/`));
      if (hit && (!best || page.href.length > best.page.href.length)) best = { section, page };
    }
  return best;
}

/** What somebody is waiting on inside a section: the only number the sidebar shows. */
export const waitingIn = (s: AdminSection, c: Counts | null) =>
  !c ? 0 : s.id === "inbox" ? inboxCount(c) : 0;
