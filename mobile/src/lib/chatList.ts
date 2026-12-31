import { router } from "expo-router";
import type { ChatList, ChatListRow } from "./types";

/*
 * A list of what is on, as Durobot sends it (the server's chat/eventList.ts):
 * the days it falls into, how a day and a time are written, and the page that
 * shows a long one whole.
 */

export type Kind = "events" | "activities";

/** Which kinds a list holds, events first. */
export const kindsIn = (list: ChatList): Kind[] => (["events", "activities"] as const).filter((k) => list[k].length > 0);

/** "40 events", "1 thing to do". */
export function howManyOf(list: ChatList, kind: Kind): string {
  const n = list.counts[kind];
  return kind === "events" ? `${n} ${n === 1 ? "event" : "events"}` : `${n} ${n === 1 ? "thing" : "things"} to do`;
}

export interface Day {
  /** Null for things to do, which are listed once each and not by day. */
  date: string | null;
  data: ChatListRow[];
}

/** The rows by day. They arrive in order. */
export function daysOf(list: ChatList, kind: Kind): Day[] {
  if (kind === "activities") return [{ date: null, data: list.activities }];
  const days: Day[] = [];
  for (const row of list.events) {
    const last = days[days.length - 1];
    if (last?.date === row.date) last.data.push(row);
    else days.push({ date: row.date, data: [row] });
  }
  return days;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const noon = (date: string) => new Date(`${date}T12:00:00`);

/** "2 Jan". */
export const shortDate = (date: string) => noon(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** "Today", "Tomorrow" or "Saturday", as of now: a list is read again days later. */
export function dayName(date: string): string {
  const now = new Date();
  if (date === iso(now)) return "Today";
  if (date === iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return "Tomorrow";
  return noon(date).toLocaleDateString("en-GB", { weekday: "long" });
}

/** "31 Dec to 3 Jan", or the one day. */
export const daysAsked = (list: ChatList) => (list.from === list.to ? `${dayName(list.from)}, ${shortDate(list.from)}` : `${shortDate(list.from)} to ${shortDate(list.to)}`);

/** "19:30" as "7:30pm". */
export function shortTime(hhmm: string): string {
  const parts = hhmm.split(":").map(Number);
  const h = parts[0];
  const m = parts[1] ?? 0;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/*
 * The list a page is opened with. It is handed over in memory: it is already
 * on the phone, and too long for an address.
 */
let held: { list: ChatList; kind: Kind } | null = null;
export const heldList = () => held;

/** Open a list on a page of its own (app/listed.tsx). */
export function openList(list: ChatList, kind: Kind): void {
  held = { list, kind };
  router.push("/listed");
}
