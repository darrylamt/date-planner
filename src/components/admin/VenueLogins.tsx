"use client";

import { useState } from "react";
import { fold } from "@/lib/fold";
import { Field } from "./Field";
import { Handover, LoginBox, UsernameField, usernameFor, usernameProblem, type Letter, type Login } from "./Logins";
import { Records, askFor, postTo } from "./Records";
import { VenueBox, type Place } from "./VenueBox";
import { dateLabel, todayIso } from "./dates";

export interface LoginRow {
  id: string;
  user_id: string;
  username: string;
  venue_id: string;
  venue: string;
  area: string;
  created_at: string;
  /** The last day of Portal Pro, which is the venue's and not the login's (0094). */
  pro: string | null;
}

const ROUTE = "/api/admin/venue-login";
const letter: Letter = (l, site) => `Your Duro! login\n\nGo to ${site}/venue\nUsername: ${l.username}\nPassword: ${l.password}`;

/** Portal Pro in a few words, or nothing for a venue that never had it. */
function Pro({ until }: { until: string | null }) {
  if (!until) return null;
  return until >= todayIso() ? <span className="badge b-ok">Pro until {dateLabel(until)}</span> : <span className="badge b-off">Pro ended {dateLabel(until)}</span>;
}

/** The offer made to venues (Ask venues) is three months, so that is the one press here. */
function threeMonths() {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + 3);
  return d.toISOString().slice(0, 10);
}

/** Venues that look after their own page, and until when each has Portal Pro. */
export function VenueLogins({ rows }: { rows: LoginRow[] }) {
  const [made, setMade] = useState<Login | null>(null);
  return (
    <>
      {made ? <Handover login={made} letter={letter} onDone={() => setMade(null)} /> : null}
      <Records<LoginRow, { venue: Place | null; username: string | null; pro: string }>
        rows={rows}
        id={(r) => r.id}
        unit={["login", "logins"]}
        placeholder="Venue or username"
        match={(r, needle) => fold(`${r.venue} ${r.username} ${r.area}`).includes(needle)}
        add="Give a venue a login"
        columns={[
          { label: "Venue", cell: (r) => r.venue },
          { label: "Area", cell: (r) => r.area || null },
          { label: "Username", cell: (r) => r.username },
          { label: "Since", cell: (r) => dateLabel(r.created_at), className: "whitespace-nowrap" },
        ]}
        under={(r) => [r.area, r.username].filter(Boolean).join(" · ")}
        tags={(r) => <Pro until={r.pro} />}
        empty="No venue has a login yet."
        title={(r) => r.venue}
        note={(r) => r.area}
        draft={(r) => ({ venue: null, username: null, pro: r?.pro ?? "" })}
        form={(d, set, r) =>
          r ? (
            <>
              <LoginBox username={r.username} url={ROUTE} body={{ action: "reset", userId: r.user_id }} letter={letter} />
              <Field label="Portal Pro until" wide help="Shows the venue how people respond to it: menu opens, Book taps, page visits, and the dishes people add and take off. Every venue sees how often it was kept or swapped.">
                <div className="flex flex-wrap gap-2">
                  <input type="date" className="inp min-w-[150px] flex-1" aria-label="Portal Pro until" min={todayIso()} value={d.pro} onChange={(e) => set({ pro: e.target.value })} />
                  <button type="button" className="btn2 !h-[38px] px-3 text-[13.5px]" onClick={() => set({ pro: threeMonths() })}>
                    3 months
                  </button>
                  {d.pro ? (
                    <button type="button" className="btn2 !h-[38px] px-3 text-[13.5px]" onClick={() => set({ pro: "" })}>
                      Off
                    </button>
                  ) : null}
                </div>
              </Field>
            </>
          ) : (
            <>
              <Field label="Venue" wide>
                <VenueBox value={d.venue} onChange={(venue) => set({ venue })} />
              </Field>
              <UsernameField value={d.username} from={d.venue?.name ?? ""} onChange={(username) => set({ username })} />
            </>
          )
        }
        problem={(d, r) => (r ? null : d.venue ? usernameProblem(d.username ?? usernameFor(d.venue.name)) : "Choose the venue.")}
        save={async (d, r) => {
          if (r) return postTo("/api/admin/venue-pro", { venueId: r.venue_id, until: d.pro || null });
          const said = await askFor<Login>(ROUTE, { action: "create", venueId: d.venue!.id, username: d.username ?? usernameFor(d.venue!.name) });
          if (said.error !== null) return said.error;
          setMade({ username: said.data.username, password: said.data.password });
          return null;
        }}
        remove={{
          ask: (r) => `Take ${r.username}'s login for ${r.venue} away? The venue's page stays as it is.`,
          run: (r) => postTo(ROUTE, { action: "revoke", linkId: r.id }),
        }}
      />
    </>
  );
}
