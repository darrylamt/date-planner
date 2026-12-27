"use client";

import { useState } from "react";
import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { ago } from "./Card";
import { Field, Tick } from "./Field";
import { Handover, LoginBox, UsernameField, usernameFor, usernameProblem, type Letter, type Login } from "./Logins";
import { Records, askFor, postTo } from "./Records";

export interface PlannerRow {
  user_id: string;
  username: string;
  display_name: string;
  contact_phone: string | null;
  is_active: boolean;
  /** Places they look after, and nights they have still to come. */
  places: number;
  nights: number;
  /** When they were last in their portal. */
  seen: string | null;
}

const ROUTE = "/api/admin/planner-login";
const letter: Letter = (l, site) =>
  `Your Duro! planner login\n\nGo to ${site}/planner/login\nUsername: ${l.username}\nPassword: ${l.password}\n\nA short tour shows you around, then you can put your first night on.`;
const Seen = ({ p }: { p: PlannerRow }) => (p.seen ? <span suppressHydrationWarning>{ago(p.seen)}</span> : <span className="text-mutedbrown">Never</span>);
const nights = (n: number) => `${n} night${n === 1 ? "" : "s"} coming up`;

/**
 * Logins for people who run events but have no fixed address.
 *
 * This hands out more than a venue's login does: what a planner adds goes
 * straight into people's evenings with nobody looking at it first. The check
 * is the conversation before the button is pressed, which is why there is no
 * form for this on the site and shouldn't be one.
 *
 * Switching somebody off stops them adding anything and keeps the login.
 * Deleting takes the login away. Either way what they made stays, and admins
 * can change it.
 */
export function PlannerLogins({ rows }: { rows: PlannerRow[] }) {
  const [made, setMade] = useState<Login | null>(null);
  return (
    <>
      {made ? <Handover login={made} letter={letter} onDone={() => setMade(null)} /> : null}
      <Records<PlannerRow, { name: string; username: string | null; phone: string; on: boolean }>
        rows={rows}
        id={(p) => p.user_id}
        unit={["planner", "planners"]}
        placeholder="Name or username"
        match={(p, needle) => fold(`${p.display_name} ${p.username}`).includes(needle)}
        add="Add a planner"
        columns={[
          { label: "Planner", cell: (p) => p.display_name },
          { label: "Username", cell: (p) => p.username },
          { label: "Nights coming up", cell: (p) => p.nights || null, className: "tabular-nums" },
          { label: "Places", cell: (p) => p.places || null, className: "tabular-nums" },
          { label: "Last in", cell: (p) => <Seen p={p} />, className: "whitespace-nowrap" },
        ]}
        under={(p) => (
          <>
            {p.username} · {nights(p.nights)}
          </>
        )}
        tags={(p) => (p.is_active ? null : <span className="badge b-off">Switched off</span>)}
        dim={(p) => !p.is_active}
        empty="Nobody yet."
        title={(p) => p.display_name}
        note={(p) => nights(p.nights)}
        draft={(p) => ({ name: p?.display_name ?? "", username: null, phone: p?.contact_phone ?? "", on: p?.is_active ?? true })}
        form={(d, set, p) => (
          <>
            <Field label="Name on their posters" wide={Boolean(p)}>
              <input className="inp" maxLength={80} placeholder="Accra Night Market" value={d.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            {p ? <LoginBox username={p.username} url={ROUTE} body={{ action: "reset", userId: p.user_id }} letter={letter} /> : <UsernameField value={d.username} from={d.name} onChange={(username) => set({ username })} />}
            <Field label="Their number" wide>
              <input className="inp" type="tel" maxLength={40} placeholder="If you have it" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            {p ? (
              <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
                <Tick checked={d.on} onChange={(on) => set({ on })}>
                  Can add nights and places
                </Tick>
                <AdminLink href={`/admin/planners/activity?planner=${p.user_id}`} className="adm-quiet max-md:!-ml-2.5">
                  See their changes <AdminIcon name="arrow" size={14} />
                </AdminLink>
              </div>
            ) : null}
          </>
        )}
        problem={(d, p) => (d.name.trim().length < 2 ? "Type the name people see on their posters." : p ? null : usernameProblem(d.username ?? usernameFor(d.name)))}
        save={async (d, p) => {
          if (!p) {
            const said = await askFor<Login>(ROUTE, { action: "create", username: d.username ?? usernameFor(d.name), displayName: d.name.trim(), contactPhone: d.phone.trim() || undefined });
            if (said.error !== null) return said.error;
            setMade({ username: said.data.username, password: said.data.password });
            return null;
          }
          // Two things the route keeps apart, and only the one that changed.
          const named = d.name.trim() !== p.display_name || d.phone.trim() !== (p.contact_phone ?? "");
          return (
            (named ? await postTo(ROUTE, { action: "update", userId: p.user_id, displayName: d.name.trim(), contactPhone: d.phone.trim() || null }) : null) ??
            (d.on !== p.is_active ? await postTo(ROUTE, { action: "suspend", userId: p.user_id, active: d.on }) : null)
          );
        }}
        remove={{
          ask: (p) => `Delete ${p.display_name}'s login? This can't be undone. Their nights and places stay, and only admins can change them after this.`,
          run: (p) => postTo(ROUTE, { action: "delete", userId: p.user_id }),
        }}
      />
    </>
  );
}
