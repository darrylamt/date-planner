import { adminDataClient } from "@/lib/adminAuth";
import { AdminLink } from "@/components/admin/AdminLink";
import { ChangeFeed } from "@/components/admin/ChangeFeed";
import { changeLines, type Change, type ChangeLine } from "@/components/admin/changeWords";
import { NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

interface Edit {
  id: number;
  created_at: string;
  user_id: string | null;
  table_name: string;
  row_id: string;
  venue_id: string | null;
  action: "insert" | "update" | "delete";
  /** What a new or removed row was called, taken out of the whole row the log keeps. */
  name?: string | null;
  title?: string | null;
  price?: string | null;
  changes?: Record<string, unknown>;
}

const THING: Record<string, [string, string]> = {
  venues: ["venue", "venues"],
  menu_items: ["dish", "dishes"],
  events: ["event", "events"],
  gaderin_activities: ["Gaderin listing", "Gaderin listings"],
  stays: ["stay", "stays"],
  destinations: ["destination", "destinations"],
  intercity_routes: ["way there", "ways there"],
};
const DID = { insert: "Added", update: "Changed", delete: "Removed" };
/** Written by the database itself, as [before, after]. The rest are written by our routes and only say what it is. */
const DIFFED = new Set(["venues", "menu_items", "events"]);
/** Longer apart than this is somebody coming back to it. */
const SITTING = 45 * 60_000;

/**
 * What the team did (staff_edits, 0095), newest first.
 *
 * The log keeps a row for every dish, so somebody importing one menu was
 * three hundred lines and the rest of the week was off the page. Rows of one
 * sitting, by one person at one place, are one line here.
 *
 * New rows are asked for by name and price only: the log holds each of them
 * whole, and a thousand whole dishes is most of a megabyte.
 */
export default async function TeamActivityPage({ searchParams }: { searchParams: { user?: string } }) {
  const db = await adminDataClient();
  const who = searchParams.user;
  const newest = { ascending: false } as const;
  const [people, made, changed] = await Promise.all([
    db.from("staff_roles").select("user_id, username"),
    (() => {
      const q = db.from("staff_edits").select("id, created_at, user_id, table_name, row_id, venue_id, action, name:changes->>name, title:changes->>title, price:changes->>price_ghs").neq("action", "update").order("created_at", newest).limit(1000);
      return who ? q.eq("user_id", who) : q;
    })(),
    (() => {
      const q = db.from("staff_edits").select("id, created_at, user_id, table_name, row_id, venue_id, action, changes").eq("action", "update").order("created_at", newest).limit(400);
      return who ? q.eq("user_id", who) : q;
    })(),
  ]);
  if (people.error || made.error || changed.error) return <NeedsMigration file="0095_staff_roles.sql" />;

  const names = new Map(((people.data ?? []) as { user_id: string; username: string | null }[]).map((p) => [p.user_id, p.username ?? "?"]));
  const news = (made.data ?? []) as unknown as Edit[];
  const edits = (changed.data ?? []) as unknown as Edit[];
  // Where either list was cut short, stop: before that the other one would tell half of it.
  const from = [news.length === 1000 ? news[999].created_at : "", edits.length === 400 ? edits[399].created_at : ""].sort()[1];
  const rows = [...news, ...edits].filter((e) => e.created_at >= from).sort((a, b) => b.created_at.localeCompare(a.created_at));

  // The names of what was changed, which the log leaves out when the name itself didn't change.
  const dishIds = [...new Set(edits.filter((e) => e.table_name === "menu_items").map((e) => e.row_id))];
  const eventIds = [...new Set(edits.filter((e) => e.table_name === "events").map((e) => e.row_id))];
  const venueIds = [...new Set(rows.map((e) => e.venue_id).filter(Boolean) as string[])];
  const areaIds = [...new Set(edits.flatMap((e) => (Array.isArray(e.changes?.area_id) ? (e.changes!.area_id as (string | null)[]) : [])).filter(Boolean) as string[])];
  const read = async (table: string, column: string, ids: string[]) => {
    const parts = [];
    for (let i = 0; i < ids.length; i += 100) parts.push(db.from(table).select(`id, ${column}`).in("id", ids.slice(i, i + 100)));
    return (await Promise.all(parts)).flatMap((p) => (p.data ?? []) as unknown as Record<string, string>[]).map((r) => [r.id, r[column]] as [string, string]);
  };
  const called = new Map((await Promise.all([read("menu_items", "name", dishIds), read("events", "title", eventIds), read("venues", "name", venueIds), read("areas", "name", areaIds)])).flat());

  interface Sitting {
    first: Edit;
    last: string;
    rows: Edit[];
  }
  const open = new Map<string, Sitting>();
  const sittings: Sitting[] = [];
  for (const e of rows) {
    const key = [e.user_id, e.table_name, e.action, e.table_name === "menu_items" ? e.venue_id : e.action === "update" ? e.row_id : ""].join("|");
    const s = open.get(key);
    if (s && Date.parse(s.last) - Date.parse(e.created_at) <= SITTING) {
      s.rows.push(e);
      s.last = e.created_at;
    } else {
      const next = { first: e, last: e.created_at, rows: [e] };
      open.set(key, next);
      sittings.push(next);
    }
  }

  const nameOf = (e: Edit) => e.name ?? e.title ?? called.get(e.row_id) ?? (typeof e.changes?.name === "string" ? e.changes.name : null);
  const changes: Change[] = [];
  for (const { first: e, rows: all } of sittings) {
    const things = new Set(all.map((x) => x.row_id));
    const [one, many] = THING[e.table_name] ?? ["thing", "things"];
    let lines: ChangeLine[] = [];
    if (e.action === "update") {
      if (DIFFED.has(e.table_name)) {
        lines = all.flatMap((x) => changeLines(x.changes ?? null, called, things.size > 1 ? (nameOf(x) ?? one) : undefined));
        // Only the machinery's own notes: nobody did that.
        if (!lines.length) continue;
      }
    } else if (things.size > 1) {
      lines = all.map((x) => ({ label: nameOf(x) ?? one, before: null, after: x.price != null && Number(x.price) > 0 ? `GHS ${Number(x.price).toLocaleString("en-GB")}` : "" }));
    }
    const venue = e.venue_id ? called.get(e.venue_id) : null;
    const name = things.size === 1 ? nameOf(e) : null;
    changes.push({
      id: String(e.id),
      at: e.created_at,
      who: (e.user_id && names.get(e.user_id)) || "Somebody who left",
      what: `${DID[e.action]} ${name ?? (things.size === 1 ? `a ${one}` : `${things.size} ${many}`)}`,
      about: venue && venue !== name ? venue : null,
      href: e.action === "delete" ? null : e.table_name === "menu_items" && e.venue_id ? `/admin/menu/${e.venue_id}` : things.size > 1 ? null : hrefOf(e),
      lines,
    });
  }

  const everybody = [...names].sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <ChangeFeed
      key={who ?? "all"}
      changes={changes}
      empty="Nothing yet."
      bar={
        <div className="adm-pills" role="group" aria-label="Whose">
          {[["", "Everybody"], ...everybody].map(([id, name]) => (
            <AdminLink key={id} href={`/admin/team/activity${id ? `?user=${id}` : ""}`} className="adm-pill" aria-current={(who ?? "") === id ? "page" : undefined}>
              {name}
            </AdminLink>
          ))}
        </div>
      }
    />
  );
}

function hrefOf(e: Edit): string | null {
  if (e.table_name === "venues") return `/admin/venues/${e.row_id}`;
  if (e.table_name === "events") return `/admin/events/${e.row_id}`;
  if (e.table_name === "stays") return `/admin/stays/${e.row_id}`;
  if (e.table_name === "destinations") return `/admin/trips/${e.row_id}`;
  return null;
}
