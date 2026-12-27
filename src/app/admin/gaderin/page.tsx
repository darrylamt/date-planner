import { adminDataClient } from "@/lib/adminAuth";
import { GaderinActivities, type GaderinRow } from "@/components/admin/GaderinActivities";
import { dayLabel } from "@/components/admin/eventWords";
import { gaderinStillOn } from "@/lib/gaderinOn";
import { fetchAllRows } from "@/lib/fetchAll";

export const dynamic = "force-dynamic";

type Row = {
  slug: string;
  url: string;
  title: string | null;
  host_name: string | null;
  location: string | null;
  price_ghs: number | null;
  image_url: string | null;
  dismissed: boolean | null;
  is_recurring: boolean;
  recurrence: { day: string }[] | null;
  event_date: string | null;
  start_time: string | null;
  scraped_at: string;
  venues: { id: string; name: string; area_id: string; areas: { name: string } | null } | null;
};

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Every Mon, Thu", "Every day" or "Sat 2 Jan, 19:00". */
function whenOf(a: Row): string {
  if (a.is_recurring && a.recurrence?.length) {
    const on = WEEK.filter((d) => a.recurrence!.some((r) => (r.day ?? "").toLowerCase().startsWith(d.toLowerCase())));
    return on.length === 7 ? "Every day" : `Every ${on.join(", ")}`;
  }
  return a.event_date ? [dayLabel(a.event_date), a.start_time?.slice(0, 5)].filter(Boolean).join(", ") : "";
}

/** What thegaderin.com has on that is still to come, read each night (scripts/scrape-gaderin.ts). */
export default async function AdminGaderinPage() {
  const db = await adminDataClient(["events"]);
  const [activities, { data: last }] = await Promise.all([
    fetchAllRows<Row>(
      (from, to) =>
        db
          .from("gaderin_activities")
          .select("slug, url, title, host_name, location, price_ghs, image_url, dismissed, is_recurring, recurrence, event_date, start_time, venues(id, name, area_id, areas(name))")
          .eq("is_active", true)
          .or(gaderinStillOn())
          .order("event_date", { nullsFirst: false })
          .order("slug")
          .range(from, to) as never
    ),
    db.from("gaderin_activities").select("scraped_at").order("scraped_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const rows: GaderinRow[] = activities.map((a) => ({
    slug: a.slug,
    url: a.url,
    title: a.title ?? a.slug,
    host: a.host_name,
    location: a.location,
    price: a.price_ghs == null ? null : Number(a.price_ghs),
    when: whenOf(a),
    image: a.image_url,
    venue: a.venues ? { id: a.venues.id, name: a.venues.name, area: a.venues.areas?.name ?? null, area_id: a.venues.area_id } : null,
    dismissed: Boolean(a.dismissed),
  }));
  return <GaderinActivities rows={rows} lastRead={(last as { scraped_at: string } | null)?.scraped_at ?? null} />;
}
