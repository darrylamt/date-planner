import { adminDataClient } from "@/lib/adminAuth";
import { AdminLink } from "@/components/admin/AdminLink";
import { ChangeFeed } from "@/components/admin/ChangeFeed";
import { changeLines, type Change } from "@/components/admin/changeWords";
import { NeedsMigration } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

interface Activity {
  id: number;
  at: string;
  user_id: string | null;
  action: string;
  entity_id: string | null;
  summary: string;
  changes: Record<string, [unknown, unknown]> | null;
}

const DID: Record<string, string> = {
  "event.create": "Put on",
  "event.update": "Changed",
  "event.delete": "Took off",
  "place.create": "Added",
  "place.update": "Changed",
  "place.delete": "Removed",
  "area.create": "Added the area",
  "logo.update": "Changed their logo",
  "logo.remove": "Removed their logo",
};

/**
 * What event planners add, change and delete in their portal (0076). It goes
 * live with no approval, so this is where that trust is checked. When each
 * was last in is on the planners' own page.
 */
export default async function PlannerActivityPage({ searchParams }: { searchParams: { planner?: string } }) {
  const db = await adminDataClient();
  const who = searchParams.planner;
  // Our own tests of the portal are called "zz-test something".
  const wanted = db.from("planner_activity").select("id, at, user_id, action, entity_id, summary, changes").neq("action", "visit").not("summary", "ilike", "zz%test%").order("at", { ascending: false }).limit(400);
  const [{ data: rows, error }, { data: planners }] = await Promise.all([who ? wanted.eq("user_id", who) : wanted, db.from("event_planners").select("user_id, display_name").order("display_name")]);
  if (error) return <NeedsMigration file="0076_planner_activity.sql" />;

  const activity = (rows ?? []) as Activity[];
  const people = (planners ?? []) as { user_id: string; display_name: string }[];
  const byId = new Map(people.map((p) => [p.user_id, p.display_name]));
  const ids = (field: string) => [...new Set(activity.flatMap((a) => a.changes?.[field] ?? []).filter((v): v is string => typeof v === "string"))];
  const read = async (table: string, wantedIds: string[]) => (wantedIds.length ? ((await db.from(table).select("id, name").in("id", wantedIds)).data ?? []) : []) as { id: string; name: string }[];
  const names = new Map((await Promise.all([read("venues", ids("venue_id")), read("areas", ids("area_id"))])).flat().map((r) => [r.id, r.name]));

  const changes: Change[] = activity.map((a) => {
    const [thing, did] = a.action.split(".");
    const said = DID[a.action] ?? a.action;
    return {
      id: String(a.id),
      at: a.at,
      who: (a.user_id && byId.get(a.user_id)) || "Somebody who left",
      what: thing === "logo" ? said : `${said} ${a.summary}`,
      href: !a.entity_id || did === "delete" ? null : thing === "place" ? `/admin/venues/${a.entity_id}` : thing === "event" ? `/admin/events/${a.entity_id}` : null,
      // A new night says itself what it is; the boxes it was made with are on its own page.
      lines: did === "update" && thing !== "logo" ? changeLines(a.changes, names) : [],
    };
  });

  return (
    <ChangeFeed
      key={who ?? "all"}
      changes={changes}
      empty="Nothing yet."
      bar={
        people.length > 1 ? (
          <div className="adm-pills" role="group" aria-label="Whose">
            {[{ user_id: "", display_name: "Everybody" }, ...people].map((p) => (
              <AdminLink key={p.user_id} href={`/admin/planners/activity${p.user_id ? `?planner=${p.user_id}` : ""}`} className="adm-pill" aria-current={(who ?? "") === p.user_id ? "page" : undefined}>
                {p.display_name}
              </AdminLink>
            ))}
          </div>
        ) : null
      }
    />
  );
}
