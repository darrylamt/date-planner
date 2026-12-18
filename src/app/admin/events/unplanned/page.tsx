import { adminDataClient } from "@/lib/adminAuth";
import { EventsWithoutPlans, type UnplannedRow } from "@/components/admin/EventsWithoutPlans";
import { fetchAllRows } from "@/lib/fetchAll";
import { menuStats } from "@/lib/menuStats";
import { EVENT_PLAN_DAYS, eventPlanReason, repeatKey, repeatingKeys, type StatusVenue } from "@/lib/eventPlanStatus";
import type { LoggedStop } from "@/lib/mealChecks";

export const dynamic = "force-dynamic";

type EventLine = {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  venue_id: string | null;
  area_id: string | null;
  cost_ghs: number | null;
  is_activity: boolean | null;
  image_url: string | null;
  source_url: string | null;
  booking_url: string | null;
  organiser_name: string | null;
};

/**
 * Events without plans (owner, 18 Dec 2026): the month's events no plan can
 * include, each with why and the fix, and the ones plans could include but
 * none has yet.
 *
 * "In a plan" is counted from what plans were made, not saved: plan_demand
 * logs every plan's stops (0097), and an event's stop carries the event's
 * own title (itinerary.ts), so a stop at its venue, under its title, in a
 * plan for its date, is the event. The team's own plans are left out.
 */
export default async function EventsWithoutPlansPage() {
  const db = await adminDataClient(["events"]);
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + EVENT_PLAN_DAYS * 86400000).toISOString().slice(0, 10);

  const [events, venues, { data: areas }, stats, logged] = await Promise.all([
    fetchAllRows<EventLine>((a, b) =>
      db
        .from("events")
        .select("id, title, event_date, start_time, venue_id, area_id, cost_ghs, is_activity, image_url, source_url, booking_url, organiser_name")
        .eq("is_active", true)
        .gte("event_date", today)
        .lte("event_date", until)
        .order("event_date")
        .order("id")
        .range(a, b)
    ),
    fetchAllRows<StatusVenue & { name: string; area_id: string }>((a, b) =>
      db
        .from("venues")
        .select("id, name, area_id, type, is_active, is_free, business_status, avg_cost_per_person_ghs, price_source, entry_fee_ghs, menu_shared_from")
        .order("id")
        .range(a, b)
    ),
    db.from("areas").select("id, name"),
    menuStats(),
    fetchAllRows<{ plan_date: string; orders: LoggedStop[] | null }>((a, b) =>
      db
        .from("plan_demand")
        .select("plan_date, orders")
        .eq("team", false)
        .gte("plan_date", today)
        .lte("plan_date", until)
        .not("orders", "is", null)
        .order("created_at")
        .range(a, b)
    ).catch(() => [] as { plan_date: string; orders: LoggedStop[] | null }[]),
  ]);

  const venueById = new Map(venues.map((v) => [v.id, v]));
  const areaName = new Map((areas ?? []).map((a: { id: string; name: string }) => [a.id, a.name]));
  const hasMenu = (id: string) => (stats.get(id)?.items ?? 0) > 0;

  // Plans that used each event: its date, its venue, its title.
  const used = new Map<string, number>();
  for (const p of logged)
    for (const st of p.orders ?? []) {
      if (!st.venue_id || !st.label) continue;
      const k = `${p.plan_date}|${st.venue_id}|${st.label.trim().toLowerCase()}`;
      used.set(k, (used.get(k) ?? 0) + 1);
    }

  const repeating = repeatingKeys(events);
  const rows: UnplannedRow[] = events
    .map((e) => {
      const venue = e.venue_id ? venueById.get(e.venue_id) : undefined;
      const reason = eventPlanReason(e, venue, hasMenu);
      return {
        id: e.id,
        title: e.title,
        date: e.event_date,
        time: e.start_time ? e.start_time.slice(0, 5) : null,
        venueId: venue?.id ?? null,
        venueName: venue?.name ?? null,
        area: (venue ? areaName.get(venue.area_id) : e.area_id ? areaName.get(e.area_id) : undefined) ?? null,
        cost: e.cost_ghs == null ? null : Number(e.cost_ghs),
        reason,
        repeating: repeating.has(repeatKey(e)),
        activity: Boolean(e.is_activity),
        plans: e.venue_id ? (used.get(`${e.event_date}|${e.venue_id}|${e.title.trim().toLowerCase()}`) ?? 0) : 0,
        image: e.image_url,
        link: e.source_url || e.booking_url,
        organiser: e.organiser_name,
      };
    })
    /*
     * Repeating events only when something needs fixing: Gaderin lists
     * thirty-odd standing activities a day, and every one would be "in no
     * plan yet" every day.
     */
    .filter((r) => r.reason !== "ok" || !r.repeating);

  const venueList = venues
    .filter((v) => v.is_active && v.type !== "stay")
    .map((v) => ({ id: v.id, name: v.name, area_id: v.area_id }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <h1 className="font-display text-[24px] font-bold">Events without plans</h1>
      <p className="mt-1 max-w-[720px] text-[14px] text-mutedbrown">
        The next {EVENT_PLAN_DAYS} days. First the events no plan can include, with what to fix; then the ones plans could
        include but none has yet, counted from every plan made for that day ({logged.length} so far, the team&apos;s left
        out). Repeating events only show here when they need a fix.
      </p>
      <EventsWithoutPlans rows={rows} venues={venueList} areaNames={Object.fromEntries(areaName)} />
    </div>
  );
}
