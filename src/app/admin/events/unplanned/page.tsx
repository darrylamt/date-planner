import { adminDataClient } from "@/lib/adminAuth";
import { EventsWithoutPlans, type UnplannedRow } from "@/components/admin/EventsWithoutPlans";
import { fetchAllRows } from "@/lib/fetchAll";
import { menuStats } from "@/lib/menuStats";
import { EVENT_PLAN_DAYS, eventPlanReason, repeatKey, repeatingKeys, type StatusVenue } from "@/lib/eventPlanStatus";
import type { LoggedStop } from "@/lib/mealChecks";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  venue_id: string | null;
  cost_ghs: number | null;
  is_activity: boolean | null;
  external_key: string | null;
  areas: { name: string } | null;
  venues: (StatusVenue & { name: string; area_id: string; areas: { name: string } | null }) | null;
};

/**
 * The month's events no plan can include, each with its fix, and the ones
 * plans could include but none has yet (owner, 18 Dec 2026).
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

  const [events, stats, logged] = await Promise.all([
    fetchAllRows<Row>(
      (a, b) =>
        db
          .from("events")
          .select(
            "id, title, event_date, start_time, venue_id, cost_ghs, is_activity, external_key, areas(name), venues(id, name, area_id, type, is_active, is_free, business_status, avg_cost_per_person_ghs, price_source, entry_fee_ghs, menu_shared_from, areas(name))"
          )
          .eq("is_active", true)
          .gte("event_date", today)
          .lte("event_date", until)
          .order("event_date")
          .order("id")
          .range(a, b) as never
    ),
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
  const hasMenu = (id: string) => (stats.get(id)?.items ?? 0) > 0;

  // Plans that used each event: its date, its venue, its title.
  const used = new Map<string, number>();
  for (const p of logged)
    for (const st of p.orders ?? []) {
      if (!st.venue_id || !st.label) continue;
      const k = `${p.plan_date}|${st.venue_id}|${st.label.trim().toLowerCase()}`;
      used.set(k, (used.get(k) ?? 0) + 1);
    }

  // A line for each event, whatever number of dates it runs on: a fix goes to all of them.
  const repeating = repeatingKeys(events);
  const lines = new Map<string, UnplannedRow>();
  for (const e of events) {
    const reason = eventPlanReason(e, e.venues, hasMenu);
    // Repeating ones only when something is wrong: Gaderin lists thirty-odd
    // standing activities a day, and each would be "in no plan yet" every day.
    if (reason === "ok" && repeating.has(repeatKey(e))) continue;
    const plans = e.venue_id ? (used.get(`${e.event_date}|${e.venue_id}|${e.title.trim().toLowerCase()}`) ?? 0) : 0;
    const key = `${repeatKey(e)}|${reason}|${plans > 0}`;
    const line = lines.get(key);
    if (line) {
      line.more += 1;
      line.plans += plans;
      continue;
    }
    const v = e.venues;
    const [source, ...slug] = (e.external_key ?? "").split(":");
    lines.set(key, {
      id: e.id,
      title: e.title,
      date: e.event_date,
      time: e.start_time?.slice(0, 5) ?? null,
      more: 0,
      venue: v ? { id: v.id, name: v.name, area: v.areas?.name ?? null, area_id: v.area_id } : null,
      area: v?.areas?.name ?? e.areas?.name ?? null,
      cost: e.cost_ghs == null ? null : Number(e.cost_ghs),
      reason,
      activity: Boolean(e.is_activity),
      plans,
      gaderin: source === "gaderin" ? slug.slice(0, -1).join(":") : null,
    });
  }

  return <EventsWithoutPlans rows={[...lines.values()]} />;
}
