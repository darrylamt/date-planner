import type { SupabaseClient } from "@supabase/supabase-js";
import { time12 } from "./format";
import { sendExpoPush, tokensForUsers, type PushMessage } from "./pushServer";
import { dayDue, eveDue, startOf, type StartsAt } from "./starTimes";

/**
 * Reminders of the events and films somebody starred (owner, 2 Jan 2027).
 * Two of them, the evening before and a few hours before it starts; when is
 * starTimes.ts, which the app reads too.
 *
 * In the voice of every other reminder (reminderCopy.ts): its name, when and
 * where, and nothing performed on their behalf. Somebody with three things on
 * the same evening gets one note with the three in it, not three notes.
 */

export interface StarredThing extends StartsAt {
  /** The star's own id, which is what is claimed. */
  star: string;
  user: string;
  starredAt: number;
  /** What the plan page calls it, to know it is in a plan already: an event's id, or "movie:" and the showing's. */
  planId: string;
  name: string;
  where: string | null;
  url: string;
}

export type Turn = "eve" | "day";

export interface Reminder {
  turn: Turn;
  user: string;
  stars: string[];
  title: string;
  body: string;
  url: string;
}

/** "8 pm", "10:30 am". */
const clock = (t: string) => time12(t.slice(0, 5)).replace(":00", "").toLowerCase();
/** On a lock screen a name has one line, and what follows it matters more than its end. */
const short = (s: string, most: number) => (s.length <= most ? s : `${s.slice(0, most - 1).replace(/[\s,:–—-]+\S*$/, "")}…`);

/** "Tomorrow", "Tonight" or "Today". */
function dayWord(turn: Turn, time: string | null): string {
  if (turn === "eve") return "Tomorrow";
  return time && Number(time.slice(0, 2)) >= 17 ? "Tonight" : "Today";
}

/** What is said of one thing, or of several at once. */
export function reminderSays(turn: Turn, things: StarredThing[]): { title: string; body: string; url: string } {
  const inOrder = [...things].sort((a, b) => (startOf(a) ?? Infinity) - (startOf(b) ?? Infinity));
  if (inOrder.length === 1) {
    const [one] = inOrder;
    const when = `${dayWord(turn, one.time)}${one.time ? ` at ${clock(one.time)}` : ""}`;
    return { title: short(one.name, 80), body: `${[when, one.where].filter(Boolean).join(", ")}.`, url: one.url };
  }
  const say = (t: StarredThing) => `${short(t.name, 42)}${t.time ? ` at ${clock(t.time)}` : ""}`;
  const shown = inOrder.slice(0, inOrder.length > 3 ? 2 : 3).map(say);
  const rest = inOrder.length - shown.length;
  const body = rest ? `${shown.join(", ")}, and ${rest} more you starred.` : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}.`;
  // Everything they starred, in the Plans tab.
  return { title: dayWord(turn, inOrder.every((t) => t.time && Number(t.time.slice(0, 2)) >= 17) ? inOrder[0].time : null), body, url: "/saved?view=starred" };
}

/**
 * Who is told what, now. `planned` holds "user planId" for what is already in
 * a plan they saved for that day: the plan has its own reminder that evening,
 * so the star does not send a second one beside it. On the day it still does.
 */
export function remindersDue(turn: Turn, things: StarredThing[], planned: Set<string>, now: number): Reminder[] {
  const due = things.filter((t) => (turn === "eve" ? eveDue(t, t.starredAt, now) && !planned.has(`${t.user} ${t.planId}`) : dayDue(t, t.starredAt, now)));
  const byUser = new Map<string, StarredThing[]>();
  for (const t of due) byUser.set(t.user, [...(byUser.get(t.user) ?? []), t]);
  return [...byUser].map(([user, mine]) => ({ turn, user, stars: mine.map((t) => t.star), ...reminderSays(turn, mine) }));
}

/* ── reading, claiming and sending ─────────────────────────────────────── */

type Place = { name: string; areas: { name: string } | null } | null;
type EventStar = { id: string; user_id: string; created_at: string; events: { id: string; title: string; event_date: string; start_time: string | null; venues: Place } };
type FilmStar = { id: string; user_id: string; created_at: string; cinema_showtimes: { id: string; title: string; film_slug: string; cinema_name: string; show_date: string; show_time: string } };

/** The table is there once 0124 has been run. */
const MISSING = /PGRST205|42P01/;
const placeOf = (v: Place) => (v ? [v.name, v.areas?.name].filter(Boolean).join(", ") : null);

/**
 * What is starred for a day and has not had this reminder. A thousand of each
 * at most, which is as many as one read gives: the run an hour later has the
 * rest, since those that were told are left out of it.
 */
async function starredOn(db: SupabaseClient, date: string, turn: Turn): Promise<StarredThing[] | "missing"> {
  const sent = turn === "eve" ? "eve_sent_at" : "day_sent_at";
  const [events, films] = await Promise.all([
    db
      .from("event_stars")
      .select("id, user_id, created_at, events!inner(id, title, event_date, start_time, is_active, venues(name, areas(name)))")
      .eq("events.event_date", date)
      .eq("events.is_active", true)
      .is(sent, null)
      .limit(1000),
    db
      .from("event_stars")
      .select("id, user_id, created_at, cinema_showtimes!inner(id, title, film_slug, cinema_name, show_date, show_time, is_active)")
      .eq("cinema_showtimes.show_date", date)
      .eq("cinema_showtimes.is_active", true)
      .is(sent, null)
      .limit(1000),
  ]);
  const error = events.error ?? films.error;
  if (error) {
    if (MISSING.test(error.code ?? "")) return "missing";
    throw new Error(error.message);
  }
  return [
    ...((events.data ?? []) as unknown as EventStar[]).map((r) => ({
      star: r.id,
      user: r.user_id,
      starredAt: Date.parse(r.created_at),
      planId: r.events.id,
      name: r.events.title,
      where: placeOf(r.events.venues),
      date: r.events.event_date,
      time: r.events.start_time?.slice(0, 5) ?? null,
      url: `/event/${r.events.id}`,
    })),
    ...((films.data ?? []) as unknown as FilmStar[]).map((r) => ({
      star: r.id,
      user: r.user_id,
      starredAt: Date.parse(r.created_at),
      planId: `movie:${r.cinema_showtimes.id}`,
      name: r.cinema_showtimes.title,
      where: `Silverbird, ${r.cinema_showtimes.cinema_name}`,
      date: r.cinema_showtimes.show_date,
      time: r.cinema_showtimes.show_time.slice(0, 5),
      url: `/film/${r.cinema_showtimes.film_slug}?showing=${r.cinema_showtimes.id}`,
    })),
  ];
}

/** What these people have in the plans they saved for a day. */
async function plannedOn(db: SupabaseClient, date: string, users: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (!users.length) return out;
  const { data } = await db.from("plans").select("user_id, itinerary").eq("inputs->>date", date).in("user_id", users);
  type Plan = { user_id: string; itinerary: { stops?: { event?: { id?: string } | null }[] } | null };
  for (const p of (data ?? []) as Plan[]) for (const s of p.itinerary?.stops ?? []) if (s.event?.id) out.add(`${p.user_id} ${s.event.id}`);
  return out;
}

export interface StarRun {
  /** 0124 has not been run, so nobody can have starred anything. */
  waiting?: boolean;
  starred: number;
  reminders: Reminder[];
  sent: number;
  failures: string[];
}

/** One run. `dry` says who would get what, and neither claims nor sends. */
export async function runStarReminders(db: SupabaseClient, now: Date, opts: { dry: boolean }): Promise<StarRun> {
  const out: StarRun = { starred: 0, reminders: [], sent: 0, failures: [] };
  const day = (ahead: number) => new Date(now.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
  const messages: PushMessage[] = [];

  for (const turn of (now.getUTCHours() >= 18 ? ["eve", "day"] : ["day"]) as Turn[]) {
    const date = day(turn === "eve" ? 1 : 0);
    const things = await starredOn(db, date, turn);
    if (things === "missing") return { ...out, waiting: true };
    out.starred += things.length;
    const planned = turn === "eve" ? await plannedOn(db, date, [...new Set(things.map((t) => t.user))]) : new Set<string>();
    const due = remindersDue(turn, things, planned, now.getTime());
    if (!due.length) continue;
    // Nothing is claimed for somebody with no phone to tell.
    const tokens = await tokensForUsers(db, due.map((r) => r.user));
    for (const r of due) {
      const phones = tokens.get(r.user) ?? [];
      if (!phones.length) continue;
      if (!opts.dry) {
        /*
         * Claimed first, as every reminder here is: one we are unsure about is
         * better missed than sent again every hour. The row is only ours if it
         * had not been sent when it was written.
         */
        const column = turn === "eve" ? "eve_sent_at" : "day_sent_at";
        const { data: mine, error } = await db.from("event_stars").update({ [column]: now.toISOString() }).in("id", r.stars).is(column, null).select("id");
        if (error || !mine?.length) continue;
      }
      out.reminders.push(r);
      for (const to of phones) messages.push({ to, title: r.title, body: r.body, data: { url: r.url } });
    }
  }

  if (!opts.dry && messages.length) {
    const { sent, failures } = await sendExpoPush(messages);
    out.sent = sent;
    out.failures = failures;
  }
  return out;
}
