import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { PullLatest, PullPlaces } from "@/components/admin/PullTables";
import { RecomputePull } from "@/components/admin/RecomputePull";
import { Views } from "@/components/admin/Views";
import { moved, periodFrom } from "@/components/admin/period";
import { COUNTED, DID } from "@/components/admin/pullWords";
import { Empty, Stat } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { PULL } from "@/lib/pull";

export const dynamic = "force-dynamic";

interface Place {
  venue_id: string;
  computed_at: string;
  shown: number;
  kept: number;
  swapped: number;
  engaged: number;
  views: number;
  effect: number;
  venues: { name: string; areas: { name: string } | null } | null;
}

interface Tap {
  id: number;
  created_at: string;
  kind: string;
  device_id: string;
  venue_id: string;
  value: number | null;
  item: string | null;
  venues: { name: string } | null;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Accra", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** What people's choices alone do to a place, without the small lift every rarely shown one gets. */
const lean = (r: Place) => Number(r.effect) - PULL.exploreMax * Math.max(0, 1 - Number(r.shown) / PULL.exploreBelow);

/** Which places people keep once Duro puts them in a plan, which they swap out, and what that does to the next plans (pull.ts). */
export default async function AdminPullPage({ searchParams }: { searchParams: { period?: string } }) {
  const db = await adminDataClient();
  const period = periodFrom(searchParams.period, "30");
  const count = async (kind: string, from: string | null, to?: string) => {
    let q = db.from("plan_signals").select("id", { count: "exact", head: true }).eq("kind", kind);
    if (from) q = q.gte("created_at", from);
    if (to) q = q.lt("created_at", to);
    const { count: n, error } = await q;
    if (error) throw error;
    return n ?? 0;
  };

  const [rows, { data: latest }, now, was] = await Promise.all([
    fetchAllRows<Place>((a, b) =>
      db.from("venue_pull").select("venue_id, computed_at, shown, kept, swapped, engaged, views, effect, venues(name, areas(name))").order("venue_id").range(a, b) as unknown as PromiseLike<{ data: Place[] | null; error: unknown }>
    ),
    db.from("plan_signals").select("id, created_at, kind, device_id, venue_id, value, item, venues(name)").order("id", { ascending: false }).limit(200),
    Promise.all(COUNTED.map((k) => count(k, period.since))),
    period.since && period.before ? Promise.all(COUNTED.map((k) => count(k, period.before, period.since!))) : null,
  ]);
  const taps = (latest ?? []) as unknown as Tap[];

  /** Until enough has been kept or swapped, nothing moves (PULL.minTotal). */
  const decided = rows.reduce((n, r) => n + Number(r.kept) + Number(r.swapped), 0);
  const places = rows
    .filter((r) => r.shown > 0 || r.kept > 0 || r.swapped > 0 || r.engaged > 0 || r.views > 0)
    .sort((a, b) => Math.abs(lean(b)) - Math.abs(lean(a)) || Number(b.kept) + Number(b.swapped) - (Number(a.kept) + Number(a.swapped)) || a.venue_id.localeCompare(b.venue_id));
  const done = rows.reduce((latest, r) => (r.computed_at > latest ? r.computed_at : latest), "");

  return (
    <>
      {decided < PULL.minTotal ? (
        <div className="mb-5">
          <Empty icon="clock">
            No place moves yet: people have kept or swapped {Math.floor(decided)} of the {PULL.minTotal} it takes.
          </Empty>
        </div>
      ) : null}
      <Views
        views={[
          {
            id: "places",
            label: "Places",
            n: places.length,
            end: (
              <>
                {done ? <span className="text-[13px] text-mutedbrown">Worked out {when(done)}</span> : null}
                <RecomputePull />
              </>
            ),
            body: (
              <PullPlaces
                rows={places.map((r) => ({
                  id: r.venue_id,
                  name: r.venues?.name ?? "?",
                  area: r.venues?.areas?.name ?? "",
                  shown: Number(r.shown),
                  kept: Number(r.kept),
                  swapped: Number(r.swapped),
                  by: Math.round(lean(r) * 100) / 100,
                }))}
              />
            ),
          },
          {
            id: "did",
            label: "What people did",
            end: <PeriodPicker current={period.key} fallback="30" />,
            body: (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {COUNTED.map((k, i) => (
                  <Stat key={k} label={DID[k].total!} value={now[i]} change={was && moved(now[i], was[i])} fewer={k === "swapped_away"} />
                ))}
              </div>
            ),
          },
          {
            id: "latest",
            label: "Latest",
            body: (
              <PullLatest
                rows={taps.map((t) => ({ id: String(t.id), venueId: t.venue_id, name: t.venues?.name ?? "?", kind: t.kind, item: t.item, phone: t.device_id.slice(0, 6), at: when(t.created_at) }))}
              />
            ),
          },
        ]}
      />
    </>
  );
}
