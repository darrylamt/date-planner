/**
 * When a starred event or film reminds somebody, and what it says.
 *
 *   npx tsx scripts/star-check.ts
 *
 * Made-up people and a made-up week: no database, and nothing is sent. Every
 * run of the job is played through (vercel.json: on the hour, 8 to 21), and
 * what comes is held against what the app said would come.
 */
import * as Times from "../src/lib/starTimes";
import * as Words from "../src/lib/starredReminders";

const { RUNS, dayDue, eveDue, remindersFor } = ("default" in Times ? (Times as unknown as { default: typeof Times }).default : Times) as typeof Times;
const { remindersDue, reminderSays } = ("default" in Words ? (Words as unknown as { default: typeof Words }).default : Words) as typeof Words;

let bad = 0;
const check = (what: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${what}${ok ? "" : `\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`}`);
};

const at = (s: string) => Date.parse(`${s}:00Z`);
/** The runs that would tell somebody, for something starred then. Each is only sent once. */
function runs(date: string, time: string | null, starred: string): string[] {
  const out: string[] = [];
  let eve = false;
  let day = false;
  for (const d of ["2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"]) {
    for (let h = RUNS.from; h <= RUNS.to; h++) {
      const now = at(`${d}T${String(h).padStart(2, "0")}:00`);
      if (now <= at(starred)) continue;
      if (!eve && eveDue({ date, time }, at(starred), now)) (eve = true), out.push(`eve ${d.slice(8)} ${h}:00`);
      if (!day && dayDue({ date, time }, at(starred), now)) (day = true), out.push(`day ${d.slice(8)} ${h}:00`);
    }
  }
  return out;
}
const SAT = "2027-01-09";

check("a party at 8 pm, starred days before", runs(SAT, "20:00", "2027-01-07T12:00"), ["eve 08 18:00", "day 09 17:00"]);
check("a class at 10:30 am", runs(SAT, "10:30", "2027-01-07T12:00"), ["eve 08 18:00", "day 09 8:00"]);
check("a run at 6 am: nobody is woken", runs(SAT, "06:00", "2027-01-07T12:00"), ["eve 08 18:00"]);
check("nobody said what time", runs(SAT, null, "2027-01-07T12:00"), ["eve 08 18:00"]);
check("starred that evening: not told again an hour later", runs(SAT, "20:00", "2027-01-08T18:40"), ["day 09 17:00"]);
check("starred on the day, in the morning", runs(SAT, "20:00", "2027-01-09T09:00"), ["day 09 17:00"]);
check("starred at half past four for eight", runs(SAT, "20:00", "2027-01-09T16:30"), ["day 09 18:00"]);
check("starred an hour before it starts", runs(SAT, "20:00", "2027-01-09T19:00"), []);
check("a film at ten past nine", runs(SAT, "21:10", "2027-01-07T12:00"), ["eve 08 18:00", "day 09 19:00"]);
check("a late one, at half past eleven", runs(SAT, "23:30", "2027-01-07T12:00"), ["eve 08 18:00", "day 09 21:00"]);
check("just after midnight on the day it is listed for", runs(SAT, "00:30", "2027-01-07T12:00"), ["eve 08 18:00"]);

// What the app says will come is what comes, for every start and every hour it could be starred at.
let differ = 0;
for (let h = 0; h < 24; h++) {
  for (const m of [0, 15, 30, 45]) {
    const time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    for (let s = at("2027-01-07T00:10"); s < at(`${SAT}T${time}`); s += 37 * 60_000) {
      const said = remindersFor({ date: SAT, time }, s);
      const came = runs(SAT, time, new Date(s).toISOString().slice(0, 16)).map((r) => r.slice(0, 3));
      if (said.eve !== came.includes("eve") || said.day !== came.includes("day")) differ++;
    }
  }
}
check("the app promises exactly what is sent", differ, 0);

/* ── the words ── */
const thing = (name: string, time: string | null, where: string | null, more: Partial<Words.StarredThing> = {}): Words.StarredThing => ({ star: name, user: "ama", starredAt: at("2027-01-07T12:00"), planId: name, name, where, date: SAT, time, url: `/event/${name}`, ...more });
const party = thing("Highlife Sundays", "20:00", "Beer Garden, Osu");
const film = thing("Paddington in Peru", "21:10", "Silverbird, Accra Mall", { url: "/film/paddington-in-peru?showing=1" });
const padel = thing("Beginner Padel", "10:30", "Padel Hub, Labone");
const market = thing("Made in Ghana Market", null, "Accra");
for (const [turn, things] of [["eve", [party]], ["day", [party]], ["day", [padel]], ["eve", [market]], ["eve", [film, party]], ["eve", [film, party, padel]], ["eve", [film, party, padel, market]], ["day", [film, party]]] as [Words.Turn, Words.StarredThing[]][]) {
  const s = reminderSays(turn, things);
  console.log(`     ${s.title} | ${s.body} | ${s.url}`);
}
check("one thing opens its own page", reminderSays("eve", [film]).url, "/film/paddington-in-peru?showing=1");
check("several open what they starred", reminderSays("eve", [film, party]).url, "/saved?view=starred");

const evening = at("2027-01-08T18:00");
check("one note each, however much they starred", remindersDue("eve", [party, film, thing("Padel", "10:00", null, { user: "kofi" })], new Set(), evening).map((r) => [r.user, r.stars.length]), [["ama", 2], ["kofi", 1]]);
check("what is in their plan already has the plan's reminder", remindersDue("eve", [party, film], new Set(["ama Highlife Sundays", "kofi Paddington in Peru"]), evening).map((r) => r.stars), [["Paddington in Peru"]]);

console.log(bad ? `\n${bad} wrong` : "\nAll as they should be.");
process.exit(bad ? 1 : 0);
