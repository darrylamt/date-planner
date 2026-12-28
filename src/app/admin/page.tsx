import Link from "next/link";
import { adminDataClient } from "@/lib/adminAuth";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { Help } from "@/components/admin/Help";
import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { moved, periodFrom, share } from "@/components/admin/period";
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

  /** How many rows in the window, and in the one before it (none for all time). Counted, never fetched; null when it couldn't be, which is not the same as none. */
  const counted = async (table: string, only: Record<string, string | boolean> = {}, filled?: string): Promise<[number | null, number | null]> => {
    const ask = async (since?: string, until?: string) => {
      let q = db.from(table).select("*", { count: "exact", head: true }).match(only);
      if (filled) q = q.not(filled, "is", null);
      if (since) q = q.gte("created_at", since);
      if (until) q = q.lt("created_at", until);
      return q.then((r) => r.count, () => null);
    };
    return period.since && period.before ? Promise.all([ask(period.since), ask(period.before, period.since)]) : [await ask(), null];
  };
  const [made, full, saved, joined, asked] = await Promise.all([
    // The team's own tests are left out, here and on Plans, so the two agree.
    counted("plan_demand", { team: false }),
    counted("plan_demand", { team: false, outcome: "ok" }),
    counted("plans"),
    // Guests have a profile too, one with no email on it: 87 of the 294 on 27 Dec 2026.
    counted("profiles", {}, "email"),
    // Questions, as Numbers -> Durobot counts them: a chat can be begun in one month and used in the next.
    counted("messages", { role: "user", "content->0->>type": "text" }),
  ]);

  const change = ([now, before]: [number | null, number | null]) => moved(now, before);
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
          <Link href="/admin/events/new" prefetch={false} className="btn2">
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
                : "Plans asked for are counted from 30 September 2026, when counting began. The rest are from the start."}{" "}
              &ldquo;Came back full&rdquo; is the share of plans that filled every stop where people asked.
            </Help>
          </h2>
          <PeriodPicker current={period.key} />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Plans asked for" value={made[0] ?? "–"} change={change(made)} href={`/admin/demand?period=${period.key}`} />
          <Stat label="Came back full" value={fullNow === null ? "–" : `${fullNow}%`} change={moved(fullNow, fullBefore)} unit="%" href={`/admin/demand?period=${period.key}`} />
          <Stat label="Plans saved" value={saved[0] ?? "–"} change={change(saved)} />
          <Stat label="New accounts" value={joined[0] ?? "–"} change={change(joined)} />
          <div className="max-lg:col-span-2">
            <Stat label="Durobot questions" value={asked[0] ?? "–"} change={change(asked)} href={`/admin/durobot?period=${period.key}`} />
          </div>
        </div>
      </section>

      <Work />
    </div>
  );
}
