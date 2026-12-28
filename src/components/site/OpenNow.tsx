"use client";

import { useEffect, useState } from "react";
import { doorSays, type OpeningPeriod } from "@/lib/hours";

/** Whether the place is open at this minute. Worked out by the reader's phone, because the page itself is made once a day. Accra keeps UTC. */
export function OpenNow({ periods }: { periods: OpeningPeriod[] }) {
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    const say = () => {
      const d = new Date();
      setSaid(doorSays(periods, d.getUTCDay(), d.getUTCHours() * 60 + d.getUTCMinutes()));
    };
    say();
    const t = setInterval(say, 60_000);
    return () => clearInterval(t);
  }, [periods]);
  return said ? <strong className="s-open">{said}</strong> : null;
}

/** The week, with today's line set bold once the phone has said which day it is. */
export function Hours({ week }: { week: { day: string; weekday: number; hours: string }[] }) {
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => setToday(new Date().getUTCDay()), []);
  return (
    <ul className="s-week">
      {week.map((d) => (
        <li key={d.day} className="s-row" aria-current={today === d.weekday ? "date" : undefined}>
          <span>{d.day}</span>
          <span className="s-dots" aria-hidden />
          <span>{d.hours}</span>
        </li>
      ))}
    </ul>
  );
}
