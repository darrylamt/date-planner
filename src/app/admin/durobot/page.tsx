import { Bars, Columns } from "@/components/admin/Bars";
import { ChatList } from "@/components/admin/ChatList";
import { Misses } from "@/components/admin/Misses";
import { PeriodPicker } from "@/components/admin/PeriodPicker";
import { Views } from "@/components/admin/Views";
import { dateLabel, dayLabel, todayIso } from "@/components/admin/dates";
import { moved, periodFrom } from "@/components/admin/period";
import { Bar, Stat } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { durobotStats } from "@/lib/durobotStats";

export const dynamic = "force-dynamic";

const DAY = 864e5;
const midnight = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** A column for every day from `from` until today, the quiet ones too. More than six weeks of them are put together by week. */
function perDay(days: string[], from: string) {
  const first = midnight(from);
  const today = midnight(todayIso());
  const weekly = (today - first) / DAY > 42;
  // A week starts on its Monday.
  const start = weekly ? first - ((new Date(first).getUTCDay() + 6) % 7) * DAY : first;
  const step = weekly ? 7 * DAY : DAY;
  const columns: { label: string; tip: string; n: number }[] = [];
  for (let at = start; at <= today; at += step) {
    const iso = new Date(at).toISOString();
    columns.push({ label: dateLabel(iso), tip: weekly ? `Week of ${dateLabel(iso)}` : dayLabel(iso), n: 0 });
  }
  for (const d of days) {
    const c = columns[Math.floor((midnight(d) - start) / step)];
    if (c) c.n++;
  }
  return { weekly, columns };
}

/** Durobot: what people ask it, what it couldn't find, and how much it is used. For admins alone: these are people's own words. */
export default async function AdminDurobotPage({ searchParams }: { searchParams: { period?: string } }) {
  const db = await adminDataClient();
  const period = periodFrom(searchParams.period, "30");
  const s = await durobotStats(db, period.since, period.before);
  const { weekly, columns } = perDay(s.days, period.since ?? s.days[s.days.length - 1] ?? todayIso());

  return (
    <>
      <Bar>
        <PeriodPicker current={period.key} fallback="30" />
      </Bar>
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Questions" value={s.now.questions} change={s.was && moved(s.now.questions, s.was.questions)} />
        <Stat label="Chats" value={s.now.chats} change={s.was && moved(s.now.chats, s.was.chats)} />
        <Stat label="People" value={s.now.people} change={s.was && moved(s.now.people, s.was.people)} />
      </div>
      <Views
        views={[
          { id: "chats", label: "Chats", n: s.chats.length, body: <ChatList rows={s.chats} /> },
          { id: "missed", label: "Couldn't find", n: s.misses.length, body: <Misses rows={s.misses} /> },
          {
            id: "use",
            label: "How it's used",
            body: (
              <div className="grid grid-cols-1 gap-8">
                <Columns title={weekly ? "Questions a week" : "Questions a day"} rows={columns} />
                <div className="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
                  <Bars title="What it did" rows={s.tools} />
                  <Bars title="Who asks most" rows={s.people} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
