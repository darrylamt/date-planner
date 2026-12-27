"use client";

import { useState } from "react";
import { fold } from "@/lib/fold";
import { ROLE_BLURB, ROLE_LABEL, STAFF_ROLES, type StaffRole } from "@/lib/staffRoles";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { ago } from "./Card";
import { Choices, Field } from "./Field";
import { Handover, LoginBox, UsernameField, usernameProblem, type Letter, type Login } from "./Logins";
import { Records, askFor, postTo } from "./Records";
import { dateLabel } from "./dates";

export interface StaffMember {
  userId: string;
  username: string;
  roles: StaffRole[];
  since: string;
  /** Changes in the last 7 days. */
  week: number;
  last: string | null;
}

const ROUTE = "/api/admin/staff";
const letter: Letter = (l, site) => `Your Duro! team login\n\nSign in at ${site}/staff/login\nUsername: ${l.username}\nPassword: ${l.password}`;
const jobs = (m: StaffMember) => m.roles.map((r) => ROLE_LABEL[r]).join(", ");
const Last = ({ m }: { m: StaffMember }) => (m.last ? <span suppressHydrationWarning>{ago(m.last)}</span> : <span className="text-mutedbrown">Nothing yet</span>);

/** The people who help, what each looks after, and their logins (0095). */
export function TeamManager({ members }: { members: StaffMember[] }) {
  const [made, setMade] = useState<Login | null>(null);
  return (
    <>
      {made ? <Handover login={made} letter={letter} onDone={() => setMade(null)} /> : null}
      <Records<StaffMember, { username: string; roles: StaffRole[] }>
        rows={members}
        id={(m) => m.userId}
        unit={["person", "people"]}
        placeholder="Username"
        match={(m, needle) => fold(`${m.username} ${jobs(m)}`).includes(needle)}
        add="Add somebody"
        columns={[
          { label: "Username", cell: (m) => m.username },
          { label: "Looks after", cell: jobs },
          { label: "Changes this week", cell: (m) => (m.week ? m.week.toLocaleString("en-GB") : null), className: "tabular-nums" },
          { label: "Last change", cell: (m) => <Last m={m} />, className: "whitespace-nowrap" },
        ]}
        under={(m) => (
          <>
            {jobs(m)} · <Last m={m} />
          </>
        )}
        empty="Nobody yet."
        title={(m) => m.username}
        note={(m) => `Here since ${dateLabel(m.since)}`}
        draft={(m) => ({ username: "", roles: m?.roles ?? [] })}
        form={(d, set, m) => (
          <>
            {m ? (
              <LoginBox username={m.username} url={ROUTE} body={{ action: "reset", userId: m.userId }} letter={letter} />
            ) : (
              <div className="md:col-span-2">
                <UsernameField value={d.username} from="" onChange={(username) => set({ username })} />
              </div>
            )}
            <Field
              label="Looks after"
              wide
              help={STAFF_ROLES.map((r) => (
                <span key={r} className="block">
                  <b>{ROLE_LABEL[r]}:</b> {ROLE_BLURB[r]}
                </span>
              ))}
            >
              <Choices
                options={STAFF_ROLES.map((r) => ({ id: r, label: ROLE_LABEL[r] }))}
                on={d.roles}
                // In the order they are listed, so choosing one and taking it back is no change.
                onToggle={(id) => set({ roles: STAFF_ROLES.filter((r) => d.roles.includes(r) !== (r === id)) })}
              />
            </Field>
            {m ? (
              <div className="md:col-span-2">
                <AdminLink href={`/admin/team/activity?user=${m.userId}`} className="adm-quiet !-ml-2.5">
                  See their changes <AdminIcon name="arrow" size={14} />
                </AdminLink>
              </div>
            ) : null}
          </>
        )}
        problem={(d, m) => (m ? null : usernameProblem(d.username)) ?? (d.roles.length ? null : "Choose what they look after.")}
        save={async (d, m) => {
          if (m) return postTo(ROUTE, { action: "roles", userId: m.userId, roles: d.roles });
          const said = await askFor<Login>(ROUTE, { action: "create", username: d.username, roles: d.roles });
          if (said.error !== null) return said.error;
          setMade({ username: said.data.username, password: said.data.password });
          return null;
        }}
        remove={{
          ask: (m) => `Remove ${m.username}? They can't sign in any more. What they changed stays.`,
          run: (m) => postTo(ROUTE, { action: "remove", userId: m.userId }),
        }}
      />
    </>
  );
}
