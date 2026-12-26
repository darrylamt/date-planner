import { waitingOnPrice } from "./budget";
import { EVENT_PLAN_DAYS, EVENT_PLAN_REASONS, eventPlanReason } from "./eventPlanStatus";
import { cache } from "react";
import { createServiceClient } from "./supabase/server";
import { menuStats } from "./menuStats";

/**
 * What currently needs attention, in one query.
 *
 * The admin side had nine equal-looking links and no way to tell which of them
 * had work waiting behind it, so the queues that matter, a phone number
 * someone reported, venues the planner is silently withholding, were only
 * found by clicking through. These counts drive the nav badges and the
 * dashboard, so the work announces itself.
 *
 * One read of the venue table rather than a count per queue: the table is
 * small, and five round trips to render a sidebar is a slow admin page.
 */
export interface AdminCounts {
  venues: number;
  /** Withheld from planning: no price and no menu, and not flagged free. */
  unpriced: number;
  /** Phone numbers awaiting approval before they can be dialled. */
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

/**
 * Cached per request, so the sidebar and the dashboard share one count. Service
 * role: call it only behind the admin gate.
 *
 * Every read at once. They were five round trips end to end after the menu
 * read, which was itself twenty pages one after another.
 */
export const adminCounts = cache(async (): Promise<AdminCounts> => {
  const supabase = createServiceClient();
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + EVENT_PLAN_DAYS * 86400000).toISOString().slice(0, 10);
  const [{ data: venues }, stats, { data: reports }, { data: issues }, { count: gaderinWaiting }, { count: vendorApplications }, { count: listingsWaiting }, { count: reviewsWaiting }, { count: groupReports }, { data: unpricedEvents }, { data: closedEvents }] =
    await Promise.all([
      /*
       * Deliberately `*` rather than a column list. Naming is_free here would
       * make the whole admin section 500 on any database that has not run
       * migration 0005 yet, and the page whose job is to show what needs doing
       * is the worst one to have fail closed.
       */
      supabase.from("venues").select("*"),
      // Grouped per venue (0090), or every row in parallel pages before it.
      menuStats(),
      /*
       * Tolerant of failing. This table arrived in migration 0009, and the
       * page whose job is to show what needs doing is the worst one to take
       * down on a database that has not run it.
       */
      supabase.from("venue_reports").select("id").eq("status", "open"),
      // Same tolerance, newer table: 0052. Unrun, this is null and the queue
      // reads zero rather than taking the dashboard down.
      supabase.from("issue_reports").select("id").eq("status", "open"),
      // Null, not an error, before 0073 and 0074 have run: the badge just stays off.
      supabase
        .from("gaderin_activities")
        .select("slug", { count: "exact", head: true })
        .eq("is_active", true)
        .eq("dismissed", false)
        .is("venue_id", null),
      supabase.from("vendor_applications").select("id", { count: "exact", head: true }).eq("status", "new"),
      // Null before 0118 runs: the badge stays off.
      supabase.from("ticket_listings").select("id", { count: "exact", head: true }).eq("status", "new").gte("starts_at", new Date().toISOString()),
      // Null before 0120 runs: the badge stays off.
      supabase.from("venue_reviews").select("id", { count: "exact", head: true }).eq("status", "held"),
      supabase.from("room_reports").select("id", { count: "exact", head: true }).eq("resolved", false),
      /*
       * For Events without plans, only the month's events that could be on
       * it, not all of them: those missing a venue or a ticket price, and
       * those at a venue switched off or a place to stay. A read of every
       * event would pass the database's 1,000-row cap within the month.
       */
      supabase
        .from("events")
        .select("id, venue_id, cost_ghs")
        .eq("is_active", true)
        .gte("event_date", today)
        .lte("event_date", until)
        .or("venue_id.is.null,cost_ghs.is.null")
        .limit(1000),
      supabase
        .from("events")
        .select("id, venue_id, cost_ghs, venues!inner(is_active, type)")
        .eq("is_active", true)
        .gte("event_date", today)
        .lte("event_date", until)
        .or("is_active.eq.false,type.eq.stay", { referencedTable: "venues" })
        .limit(1000),
    ]);

  const menuCount = new Map<string, number>();
  /** Items per category per venue, so a queue can ask the right question. */
  const buckets = new Map<string, Record<string, number>>();
  const menuLatest = new Map<string, string>();
  for (const [id, st] of stats) {
    menuCount.set(id, st.items);
    buckets.set(id, st.byCategory);
    if (st.latest) menuLatest.set(id, st.latest);
  }

  const cutoff = Date.now() - STALE_DAYS * 86400000;

  const rows = venues ?? [];
  const active = rows.filter((v: any) => v.is_active);
  const venueById = new Map(rows.map((v: any) => [v.id as string, v]));

  return {
    gaderinWaiting: gaderinWaiting ?? 0,
    listingsWaiting: listingsWaiting ?? 0,
    reviewsWaiting: reviewsWaiting ?? 0,
    groupReports: groupReports ?? 0,
    vendorApplications: vendorApplications ?? 0,
    // The same rule as the page (eventPlanStatus.ts): only what keeps an event out of every plan.
    eventsUnplanned: [
      ...new Map(
        ([...(unpricedEvents ?? []), ...(closedEvents ?? [])] as { id: string; venue_id: string | null; cost_ghs: number | null }[]).map((e) => [e.id, e])
      ).values(),
    ].filter((e) => EVENT_PLAN_REASONS[eventPlanReason(e, e.venue_id ? venueById.get(e.venue_id) : null, (id) => (menuCount.get(id) ?? 0) > 0)].blocks).length,
    venues: rows.length,
    /*
     * `?? false` so this reads correctly before migration 0005 adds the column.
     *
     * Counted through the share, like thinMenus below. A branch priced from
     * another venue's menu has no items under its own id, so counting by that
     * alone called it unpriced and put it in a queue whose whole job is
     * "somebody type a price in here" when the price already exists one row
     * over. Same mistake the thin-menu badge made with the Honeysuckle
     * branches, and there are eight branches in the catalogue now.
     */
    // Switched-off venues waiting on a price count too; closed ones do not.
    // The same rule as the Unpriced page (budget.ts waitingOnPrice).
    unpriced: rows.filter((v: any) => waitingOnPrice(v, (menuCount.get((v.menu_shared_from as string | null) || v.id) ?? 0) > 0)).length,
    // Counted across every venue, not just active ones: a number on a paused
    // venue is still a number that could be dialled if it is switched back on.
    phonesPending: rows.filter((v: any) => v.phone_status === "pending").length,
    phonesReported: rows.filter((v: any) => (v.phone_report_count ?? 0) > 0).length,
    noHours: active.filter(
      (v: any) => !Array.isArray(v.opening_periods) || v.opening_periods.length === 0
    ).length,
    unlinked: active.filter((v: any) => !v.google_place_id).length,
    openReports: (reports ?? []).length,
    openIssues: (issues ?? []).length,
    /*
     * Five is the point at which a spread of four dishes stops being the whole
     * menu. Below it, every group that eats there is served the same handful
     * whatever they asked for.
     */
    /*
     * Counted through the share, so a branch priced from another venue's menu
     * is judged on that menu. The Honeysuckle's four branches were each
     * counted as having nothing and inflated this queue by four.
     */
    /*
     * Counted on what the venue can actually serve, not on main courses, and
     * through the share. Asking a bubble tea shop how many mains it has is the
     * wrong question: Daddy boba has 32 drinks and no food and was sitting in
     * this queue waiting for a menu it is never going to have.
     */
    thinMenus: active.filter((v: any) => {
      if (v.type !== "restaurant" && v.type !== "cafe") return false;
      const owner = (v.menu_shared_from as string | null) || v.id;
      const b = buckets.get(owner) ?? {};
      const serves =
        b.main ?? b.other ?? b.starter ?? b.dessert ?? b.drink ?? b.activity ?? 0;
      return serves < 5;
    }).length,
    staleMenus: active.filter((v: any) => {
      const latest = menuLatest.get(v.id);
      // A venue priced by its per-person figure has no menu to go stale.
      if (!latest) return (menuCount.get(v.id) ?? 0) > 0;
      return new Date(latest).getTime() < cutoff;
    }).length,
  };
});
