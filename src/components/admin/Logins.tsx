"use client";

import { useState } from "react";
import { fold } from "@/lib/fold";
import { normaliseUsername } from "@/lib/venueUsername";
import { Field } from "./Field";
import { askFor } from "./Records";

/**
 * Handing somebody a login. The team, venues, event planners and shops all
 * get a username and a password here, and four pages each had their own way
 * of showing one (27 Dec 2026).
 *
 * The password is on the screen once and kept nowhere it could be read back:
 * what we can look up, somebody else could. A lost one is a press away from a
 * new one, so nothing is lost with it.
 */
export interface Login {
  username: string;
  password: string;
}

/** What to send them. `site` is where this page was opened, so the address in it always works. */
export type Letter = (login: Login, site: string) => string;

/** A username to start from: their name, in small letters and dashes. */
export const usernameFor = (name: string) =>
  fold(name)
    // "Adom's Bakes" is adoms-bakes.
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 30)
    .replace(/^-+|-+$/g, "");

function Copy({ text, children, className = "btn2 btnsm" }: { text: () => string; children: string; className?: string }) {
  const [said, setSaid] = useState<string | null>(null);
  const say = (s: string) => {
    setSaid(s);
    setTimeout(() => setSaid(null), 2500);
  };
  return (
    <button type="button" className={className} onClick={() => void navigator.clipboard.writeText(text()).then(() => say("Copied"), () => say("Copy it by hand"))}>
      {said ?? children}
    </button>
  );
}

/** A login just made, and what to send with it. */
export function Handover({ login, letter, onDone }: { login: Login; letter: Letter; onDone: () => void }) {
  return (
    <section className="adm-handover" role="status">
      <h2 className="adm-section-title break-words">Send this to {login.username}</h2>
      <p className="mt-0.5 text-[13.5px] text-mutedbrown">The password is only shown now.</p>
      {/* Side by side on a page, one under the other in a panel. */}
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,250px),1fr))] gap-2">
        {(["username", "password"] as const).map((k) => (
          <div key={k}>
            <div className="flbl first-letter:uppercase">{k}</div>
            <div className="adm-code">
              <code>{login[k]}</code>
              <Copy text={() => login[k]}>Copy</Copy>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <Copy text={() => letter(login, window.location.origin)} className="btn btnsm">
          Copy as a message
        </Copy>
        <button type="button" className="btn2 btnsm" onClick={onDone}>
          Done
        </button>
      </div>
    </section>
  );
}

/** The login of somebody who has one, and a new password for it. `body` is what the route needs to know whose. */
export function LoginBox({ username, url, body, letter, children }: { username: string; url: string; body: Record<string, unknown>; letter: Letter; children?: React.ReactNode }) {
  const [login, setLogin] = useState<Login | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function renew() {
    if (!window.confirm(`Make a new password for ${username}? The old one stops working.`)) return;
    setError(null);
    const said = await askFor<{ password: string }>(url, body);
    if (said.error !== null) return setError(said.error);
    setLogin({ username, password: said.data.password });
  }

  if (login)
    return (
      <div className="md:col-span-2 [&>section]:mb-0">
        <Handover login={login} letter={letter} onDone={() => setLogin(null)} />
      </div>
    );
  return (
    <Field label="Username" wide>
      <div className="flex flex-wrap items-center gap-2">
        <div className="adm-code min-w-[150px] flex-1 pr-3">
          <code>{username}</code>
        </div>
        <button type="button" className="btn2 !h-[38px] px-3 text-[13.5px]" onClick={() => void renew()}>
          New password
        </button>
        {children}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-[13.5px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
    </Field>
  );
}

/** Where a new login's username is typed. It follows the name it is for until somebody types their own. */
export function UsernameField({ value, from, onChange, help }: { value: string | null; from: string; onChange: (typed: string) => void; help?: React.ReactNode }) {
  return (
    <Field label="Username" help={help}>
      <input className="inp" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} value={value ?? usernameFor(from)} onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s+/g, "-"))} />
    </Field>
  );
}

/** Why a username can't be used, if it can't: the rule every login route keeps. */
export const usernameProblem = (u: string) => (normaliseUsername(u) ? null : "The username needs 3 to 30 letters, numbers, dots or dashes.");
