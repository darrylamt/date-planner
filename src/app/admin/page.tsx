import Link from "next/link";
import { adminDataClient } from "@/lib/adminAuth";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { Help } from "@/components/admin/Help";
import { PeriodPicker, periodFrom } from "@/components/admin/Period";
import { Waiting, Work } from "@/components/admin/TodayLists";
import { Stat } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

/**
 * Today: who is waiting, how it is going, and what is piling up, in that
 * order. The two lists come from the numbers the menu already holds
 * (TodayLists.tsx); all this reads is five counts and the five before them.
 */
export default async function AdminTodayPage({ searchParams }: { searchParams: { period?: string } }) {
  const db = await adminDataClient();
  const period = periodFrom(searchParams.period);

  /** How many rows in the window, and in the one before it (none for all time). Counted, never fetched. */
  const counted = async (table: string, only?: { column: string; is: string }): Promise<[number, number | null]> => {
    const ask = () => {
      const q = db.from(table).select("*", { count: "exact", head: true });
      return only ? q.eq(only.column, only.is) : q;
    };
    if (!period.since || !period.before) return [(await ask()).count ?? 0, null];
    const [now, before] = await Promise.all([ask().gte("created_at", period.since), ask().gte("created_at", period.before).lt("created_at", period.since)]);
    return [now.count ?? 0, before.count ?? 0];
  };
  const [made, full, saved, joined, chats] = await Promise.all([
    counted("plan_demand"),
    counted("plan_demand", { column: "outcome", is: "ok" }),
    counted("plans"),
    counted("profiles"),
    counted("conversations"),
  ]);

  const change = ([now, before]: [number, number | null]) => (before === null ? null : now - before);
  const share = (n: number | null, of: number | null) => (n !== null && of ? Math.round((n / of) * 100) : null);
  const fullNow = share(full[0], made[0]);
  const fullBefore = share(full[1], made[1]);
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Accra" }).format(new Date());

  return (
    <div className="grid gap-8 lg:pt-1">
      <section>
        <div className="mb-6 flex flex-wrap items-center gap-2.5">
          {/* The phone's top bar already says Today. */}
          <h1 className="mr-auto max-lg:hidden">{today}</h1>
          <Link href="/admin/venues/new" prefetch={false} className="btn2">
            <AdminIcon name="plus" size={15} /> Add a venue
          </Link>
          <Link href="/admin/events?add=1" prefetch={false} className="btn2">
            <AdminIcon name="plus" size={15} /> Add an event
          </Link>
        </div>
        <h2 className="adm-section-title mb-3">Waiting for you</h2>
        <Waiting />
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="adm-section-title flex items-center gap-2">
            {period.heading}
            <Help about="these numbers" small>
              {period.days
                ? `The arrows compare with the ${period.days} days before.`
                : "Plans made are counted from 30 September 2026, when counting began. The rest are from the start."}{" "}
              &ldquo;Came back full&rdquo; is the share of plans that filled every stop where people asked.
            </Help>
          </h2>
          <PeriodPicker path="/admin" current={period.key} />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Plans made" value={made[0]} change={change(made)} href="/admin/demand" />
          <Stat label="Came back full" value={fullNow === null ? "–" : `${fullNow}%`} change={fullNow !== null && fullBefore !== null ? fullNow - fullBefore : null} unit="%" href="/admin/demand" />
          <Stat label="Plans saved" value={saved[0]} change={change(saved)} />
          <Stat label="New accounts" value={joined[0]} change={change(joined)} />
          <div className="max-lg:col-span-2">
            <Stat label="Durobot chats" value={chats[0]} change={change(chats)} href="/admin/durobot" />
          </div>
        </div>
      </section>

      <Work />
    </div>
  );
}
