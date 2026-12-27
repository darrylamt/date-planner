import { redirect } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { EventList, type EventLine } from "@/components/admin/EventList";
import { fetchAllRows } from "@/lib/fetchAll";
import { isActivity } from "@/lib/eventKind";
import { repeatKey } from "@/lib/eventPlanStatus";

export const dynamic = "force-dynamic";

/** How far back Past goes. */
const PAST_DAYS = 60;

type Row = {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  venue_id: string | null;
  cost_ghs: number | null;
  category: string;
  source_url: string | null;
  audience: string | null;
  is_activity: boolean | null;
  is_active: boolean;
  image_url: string | null;
  venues: { name: string } | null;
  areas: { name: string } | null;
};

/**
 * What is on, soonest first. Everything there ever was came with this page
 * before, whole: 4 MB, mostly nights that were over. Now it is the coming
 * ones and the columns shown, and the last sixty days when asked for.
 */
export default async function AdminEventsPage({ searchParams }: { searchParams: { add?: string; when?: string } }) {
  if (searchParams.add) redirect("/admin/events/new");
  const db = await adminDataClient(["events"]);
  const past = searchParams.when === "past";
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const since = new Date(Date.now() - PAST_DAYS * 86_400_000).toISOString().slice(0, 10);

  const rows = await fetchAllRows<Row>((a, b) => {
    const q = db
      .from("events")
      .select("id, title, event_date, start_time, venue_id, cost_ghs, category, source_url, audience, is_activity, is_active, image_url, venues(name), areas(name)");
    return (past ? q.gte("event_date", since).lte("event_date", today) : q.gte("event_date", today))
      .order("event_date", { ascending: !past })
      .order("start_time", { ascending: !past, nullsFirst: past })
      .order("id")
      .range(a, b) as never;
  });

  // Over is over, whatever the switch says: tonight's show leaves the list as it starts.
  const over = (e: Row) => e.event_date < today || (e.event_date === today && Boolean(e.start_time) && e.start_time!.slice(0, 5) <= now.slice(11, 16));

  const lines = new Map<string, EventLine>();
  for (const e of rows) {
    if (over(e) !== past) continue;
    // Its dates that are on and the ones switched off are two lines: they are not the same news.
    const key = `${repeatKey(e)}|${e.is_active}`;
    const line = lines.get(key);
    if (line) {
      line.more += 1;
      continue;
    }
    lines.set(key, {
      id: e.id,
      title: e.title,
      date: e.event_date,
      time: e.start_time?.slice(0, 5) ?? null,
      more: 0,
      venue: e.venues?.name ?? null,
      area: e.areas?.name ?? null,
      cost: e.cost_ghs == null ? null : Number(e.cost_ghs),
      activity: isActivity(e),
      audience: e.audience === "women" ? "Ladies only" : e.audience === "men" ? "Men only" : null,
      // Nothing is worth chasing about a night that is over.
      missing: past ? [] : [e.venue_id ? "" : "No venue", e.cost_ghs == null ? "No price" : "", e.start_time ? "" : "No time", e.image_url ? "" : "No poster"].filter(Boolean),
      off: !e.is_active,
    });
  }

  return <EventList key={past ? "past" : "next"} events={[...lines.values()]} past={past} />;
}
