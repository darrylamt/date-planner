import { waitingOnPrice } from "./budget";
import { EVENT_PLAN_DAYS, EVENT_PLAN_REASONS, eventPlanReason } from "./eventPlanStatus";
import { fetchAllRows } from "./fetchAll";
import { createFreshServiceClient } from "./supabase/server";
import { gaderinStillOn } from "./gaderinOn";
import { menuStats } from "./menuStats";
import { PHONES_TO_CHECK } from "./phoneCheck";

/**
 * What currently needs attention.
 *
 * The admin side had nine equal-looking links and no way to tell which of them
 * had work waiting behind it, so the queues that matter, a phone number
 * someone reported, venues the planner is silently withholding, were only
 * found by clicking through. These counts drive the badges and Today, so the
 * work announces itself.
 */
export interface AdminCounts {
  venues: number;
  /** Withheld from planning: no price and no menu, and not flagged free. */
  unpriced: number;
  /** Phone numbers nobody has approved: proposed, or live all the same (phoneCheck.ts). */
  phonesPending: number;
  /** Live numbers a user has questioned. The most urgent queue. */
  phonesReported: number;
  /** Active venues not corroborated against the web. */
  noHours: number;
  /** Menus untouched for more than 90 days, or never priced at all. */
  staleMenus: number;
  /** Active venues with no Google link, so a closure would go unnoticed. */
  unlinked: number;
  /** Open reports from people who were actually there. */
  openReports: number;
  /**
   * Open reports about Duro itself rather than a venue.
   *
   * Separate from openReports because they are answered by different work:
   * one is a catalogue edit, the other is a bug. Chat told paying users they
   * were out of messages for an unknown stretch and nothing counted it.
   */
  openIssues: number;
  /**
   * Restaurants and cafes the planner cannot order a proper meal from.
   *
   * The Buka has four dishes on file and all four are vegetarian, so every
   * plan that sent someone there ordered a table of vegetarian stews. The
   * planner was not wrong; the catalogue only held that. A place people eat
   * at needs enough of its menu on file for the choice to mean anything.
   */
  thinMenus: number;
  /** Gaderin activities still needing a venue (0073, 0074). Zero before those run. */
  gaderinWaiting: number;
  /** Events read from ticketing sites waiting for review (0118). */
  listingsWaiting: number;
  /** Reviews held by the filter or reports, waiting for the team (0120). */
  reviewsWaiting: number;
  /** Reports on group messages nobody has answered (0123). */
  groupReports: number;
  /** Cake and flower shops waiting on an answer (0078). Zero before it runs. */
  vendorApplications: number;
  /** Upcoming events no plan can include: no venue, no price, or a venue switched off (eventPlanStatus.ts). */
  eventsUnplanned: number;
}

const STALE_DAYS = 90;

/** What the counts need of a venue, and no more: every column was 1.9 MB, this is a twelfth of it. */
type CountedVenue = {
  id: string;
  type: string;
  is_active: boolean;
  is_free: boolean | null;
  business_status: string | null;
  avg_cost_per_person_ghs: number | null;
  price_source: string | null;
  entry_fee_ghs: number | null;
  menu_shared_from: string | null;
};
const VENUE_COLUMNS = "id, type, is_active, is_free, business_status, avg_cost_per_person_ghs, price_source, entry_fee_ghs, menu_shared_from";

/** The last count, kept in the server's memory: the badges and Today ask for the same numbers seconds apart. */
let kept: { at: number; counts: AdminCounts } | null = null;
const KEEP_MS = 60_000;

/**
 * The counts, at most a minute old. `fresh` counts again, for right after
 * something was saved (/api/admin/counts?fresh=1).
 *
 * Service role: call it only behind the admin gate.
 */
export async function adminCounts({ fresh = false } = {}): Promise<AdminCounts> {
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.counts;
  const counts = await count();
  kept = { at: Date.now(), counts };
  return counts;
}

/**
 * Every read at once, and only the number wherever the database can do the
 * counting. A table that is not there yet reads as nothing waiting. A read
 * that failed doesn't: this throws, and the browser keeps the numbers it had
 * (adminLive.ts), rather than ticking off a report nobody has seen.
 */
async function count(): Promise<AdminCounts> {
  const db = createFreshServiceClient();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const until = new Date(now.getTime() + EVENT_PLAN_DAYS * 86400000).toISOString().slice(0, 10);
  const only = { count: "exact", head: true } as const;
  const venuesWhere = () => db.from("venues").select("id", only);
  /*
   * For events not in plans, only the month's events that could be on the
   * list: those missing a venue or a ticket price, and those at a venue
   * switched off or a place to stay. A read of every event would pass the
   * database's 1,000-row cap within the month.
   */
  const monthsEvents = (columns: string) =>
    db.from("events").select(columns).eq("is_active", true).gte("event_date", today).lte("event_date", until).limit(1000);

  const [all, phonesPending, phonesReported, noHours, unlinked, reports, issues, gaderin, vendors, listings, reviews, groups, venueRows, stats, unpricedEvents, closedEvents] =
    await Promise.all([
      venuesWhere(),
      // Across every venue, not just active ones: a number on a paused venue
      // is still a number that could be dialled if it is switched back on.
      venuesWhere().or(PHONES_TO_CHECK),
      venuesWhere().gt("phone_report_count", 0),
      venuesWhere().eq("is_active", true).or("opening_periods.is.null,opening_periods.eq.[]"),
      venuesWhere().eq("is_active", true).is("google_place_id", null),
      db.from("venue_reports").select("id", only).eq("status", "open"),
      db.from("issue_reports").select("id", only).eq("status", "open"),
      db.from("gaderin_activities").select("slug", only).eq("is_active", true).eq("dismissed", false).is("venue_id", null).or(gaderinStillOn(today)),
      db.from("vendor_applications").select("id", only).eq("status", "new"),
      db.from("ticket_listings").select("id", only).eq("status", "new").gte("starts_at", now.toISOString()),
      // The same rule as the list (adminInbox.ts): held, or reported at all.
      db.from("venue_reviews").select("id", only).or("status.eq.held,reports.gt.0").neq("status", "removed"),
      db.from("room_reports").select("id", only).eq("resolved", false),
      fetchAllRows<CountedVenue>((a, b) => db.from("venues").select(VENUE_COLUMNS).order("id").range(a, b), 1000, 2),
      // Grouped per venue (0090), or every row in parallel pages before it.
      menuStats(),
      monthsEvents("id, venue_id, cost_ghs").or("venue_id.is.null,cost_ghs.is.null"),
      monthsEvents("id, venue_id, cost_ghs, venues!inner(is_active, type)").or("is_active.eq.false,type.eq.stay", { referencedTable: "venues" }),
    ]);

  // Asked for by number alone, a missing table is no error, only no number.
  if ([all, phonesPending, phonesReported, noHours, unlinked, reports, issues, gaderin, vendors, listings, reviews, groups, unpricedEvents, closedEvents].some((r) => r.error))
    throw new Error("Could not count what is waiting.");

  /*
   * Through the share everywhere: a branch priced from another venue's menu
   * has no dishes under its own id, and counting by that alone put it in
   * queues whose whole job is "somebody type a price in here" when the price
   * already exists one row over.
   */
  const dishes = (v: { id: string; menu_shared_from?: string | null }) => stats.get(v.menu_shared_from || v.id);
  const venueById = new Map(venueRows.map((v) => [v.id, v]));
  const cutoff = now.getTime() - STALE_DAYS * 86400000;
  const active = venueRows.filter((v) => v.is_active);
  const events = [...((unpricedEvents.data ?? []) as unknown as EventBit[]), ...((closedEvents.data ?? []) as unknown as EventBit[])];

  return {
    venues: all.count ?? venueRows.length,
    phonesPending: phonesPending.count ?? 0,
    phonesReported: phonesReported.count ?? 0,
    noHours: noHours.count ?? 0,
    unlinked: unlinked.count ?? 0,
    openReports: reports.count ?? 0,
    openIssues: issues.count ?? 0,
    gaderinWaiting: gaderin.count ?? 0,
    vendorApplications: vendors.count ?? 0,
    listingsWaiting: listings.count ?? 0,
    reviewsWaiting: reviews.count ?? 0,
    groupReports: groups.count ?? 0,
    // The same rule as the No price page (budget.ts waitingOnPrice): switched-off
    // venues waiting on a price count too, closed ones do not.
    unpriced: venueRows.filter((v) => waitingOnPrice(v, (dishes(v)?.items ?? 0) > 0)).length,
    /*
     * Judged on what the venue serves, not on main courses: asking a bubble
     * tea shop how many mains it has is the wrong question. Five is where a
     * spread of four dishes stops being the whole menu.
     */
    thinMenus: active.filter((v) => {
      if (v.type !== "restaurant" && v.type !== "cafe") return false;
      const b = dishes(v)?.byCategory ?? {};
      return (b.main ?? b.other ?? b.starter ?? b.dessert ?? b.drink ?? b.activity ?? 0) < 5;
    }).length,
    staleMenus: active.filter((v) => {
      const own = stats.get(v.id);
      // A venue priced by its per-person figure has no menu to go stale.
      if (!own?.latest) return (own?.items ?? 0) > 0;
      return new Date(own.latest).getTime() < cutoff;
    }).length,
    // The same rule as the page (eventPlanStatus.ts): only what keeps an event out of every plan.
    eventsUnplanned: [...new Map(events.map((e) => [e.id, e])).values()].filter(
      (e) => EVENT_PLAN_REASONS[eventPlanReason(e, e.venue_id ? venueById.get(e.venue_id) : null, (id) => (stats.get(id)?.items ?? 0) > 0)].blocks
    ).length,
  };
}

type EventBit = { id: string; venue_id: string | null; cost_ghs: number | null };
