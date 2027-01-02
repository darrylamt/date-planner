import { useEffect, useState } from "react";
import { datesOf, daySays, eventSeen, fetchEvent, hourSays, sameOn, whereSays, type EventDetail } from "./events";

/*
 * The event, or the activity, a plan is being built round ("Plan around it" on
 * its page, or on one of Durobot's cards), as the questions need it: what it
 * is, and whether it is on at the day and the time they are now asking for.
 * The planner reads it again for itself (PlanInputs.eventId).
 */
export interface RoundEvent {
  /** Null until it is read. */
  event: EventDetail | null;
  /** Read, and it has been called off or taken down. */
  gone: boolean;
  /** It is on that day too, and this is that day's: an activity is listed once for each of its dates. */
  thatDays: string | null;
  /** Its dates are read, and that day is not among them. */
  off: boolean;
}

export function useRoundEvent(id: string | undefined, date: string): RoundEvent {
  const [read, setRead] = useState<{ id: string; event: EventDetail | null } | null>(null);
  const event = id ? (eventSeen(id) ?? (read?.id === id ? read.event : null)) : null;
  useEffect(() => {
    if (!id || eventSeen(id)) return;
    let on = true;
    fetchEvent(id).then(
      (e) => on && setRead({ id, event: e }),
      () => undefined
    );
    return () => {
      on = false;
    };
  }, [id]);

  const [other, setOther] = useState<{ key: string; id: string | null } | null>(null);
  const key = event && event.event_date !== date ? `${event.id} ${date}` : null;
  useEffect(() => {
    if (!key || !event) return;
    let on = true;
    void datesOf(event).then((all) => {
      // None at all is a read that failed, and nothing is said of it.
      if (!on || !all.length) return;
      const there = all.filter((d) => d.event_date === date);
      const same = there.find((d) => d.start_time === event.start_time) ?? there[0];
      if (same) sameOn(event, same);
      setOther({ key, id: same?.id ?? null });
    });
    return () => {
      on = false;
    };
    // `key` is the event and the day together.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const known = key !== null && other?.key === key ? other : null;
  return { event, gone: Boolean(id && !event && read?.id === id), thatDays: known?.id ?? null, off: Boolean(known && !known.id) };
}

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** When and where it is, or why it would not be in a plan for then: the planner takes one that starts within half an hour of setting out, and before the end (planner.ts). */
export function roundEventSays({ event, gone, off }: RoundEvent, asked: { startTime: string; hours: number }): string | null {
  if (gone) return "It isn't on any more. Take it off to plan without it.";
  if (!event) return null;
  if (off) return "It isn't on that day, so it won't be in the plan.";
  const at = event.start_time ? minutesOf(event.start_time) : null;
  const from = minutesOf(asked.startTime);
  if (at !== null && (at < from - 30 || at >= from + Math.round(asked.hours * 60))) return `It starts at ${hourSays(event.start_time!)}, so it won't be in a plan for that time.`;
  return [[daySays(event.event_date, event.start_time), event.start_time ? hourSays(event.start_time) : null].filter(Boolean).join(", "), whereSays(event.venue)].filter(Boolean).join(" · ");
}
