import Link from "next/link";
import type { ReactNode } from "react";
import { clock, skyAt } from "@/lib/sky";
import { Door } from "./Door";
import { PartnerSignIn } from "./PartnerSignIn";
import { Site } from "./Site";

/*
 * The three partner sign-ins, in the order an evening meets them: the cake is
 * picked up, dinner is eaten, the night is danced. Each door opens on its own
 * hour with the other two either side, because the three are easy to mistake
 * for one another (one namespace of usernames, three addresses).
 */
const DOORS = [
  { key: "vendor", at: "17:30", name: "Cake and flower shops", href: "/vendor/login" },
  { key: "venue", at: "19:30", name: "Restaurants, bars and venues", href: "/venue/login" },
  { key: "planner", at: "22:00", name: "Event planners", href: "/planner/login" },
] as const;

function Hour({ at }: { at: string }) {
  const c = clock(at);
  return (
    <p className="s-poster s-clock">
      {c.at}
      <small>{c.half}</small>
    </p>
  );
}

export function PartnerDoor({ door, title, say, wrong, children }: { door: (typeof DOORS)[number]["key"]; title: string; say: string; /** Said to somebody signed in as something else. */ wrong: string | null; /** What stands under the form. */ children: ReactNode }) {
  const here = DOORS.findIndex((d) => d.key === door);
  const next = (d: (typeof DOORS)[number]) => (
    <Link key={d.key} href={d.href} prefetch={false} className={`s-sky s-sky-${skyAt(d.at)} s-door-next`}>
      <span aria-hidden>
        <Hour at={d.at} />
      </span>
      {d.name}
    </Link>
  );
  const others = DOORS.filter((d) => d.key !== door);
  return (
    <Site frame="quiet" action={null}>
      <Door sky={skyAt(DOORS[here].at)} top={<Hour at={DOORS[here].at} />} title={title} say={say} above={DOORS.slice(0, here).map(next)} below={DOORS.slice(here + 1).map(next)}>
        <h2 className="s-h2">Sign in</h2>
        <PartnerSignIn wrong={wrong} />
        <div className="s-door-foot">{children}</div>
        <p className="s-note s-door-others">
          Somebody else’s door?{" "}
          {others.map((d, i) => (
            <span key={d.key}>
              {i ? ", or " : ""}
              <Link href={d.href} prefetch={false} className="s-link">
                {d.name}
              </Link>
            </span>
          ))}
          .
        </p>
      </Door>
    </Site>
  );
}
