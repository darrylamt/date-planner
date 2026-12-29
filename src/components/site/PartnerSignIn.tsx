"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { emailForUsername } from "@/lib/venueUsername";

/**
 * The form on every partner door. Partners were given a username, not an email
 * address, so that is all it asks for. Venues, event planners and shops share
 * one namespace of usernames, so whoever signs in at the wrong door is sent to
 * their own.
 */
export function PartnerSignIn({ wrong }: { wrong: string | null }) {
  const router = useRouter();
  const id = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const { data, error: err } = await createClient().auth.signInWithPassword({ email: emailForUsername(username), password });
    if (err) {
      setBusy(false);
      // Never "no such username": that would tell anybody which partners have accounts.
      return setError(/failed to fetch|network|load failed/i.test(err.message) ? "We couldn’t connect. Check your internet and try again." : "That username and password do not match.");
    }
    const meta = data.user?.user_metadata ?? {};
    router.push(meta.gift_vendor ? "/vendor" : meta.event_planner ? "/planner" : "/venue");
    router.refresh();
  }

  return (
    <form onSubmit={signIn}>
      {wrong ? <p className="s-say s-say-bad">{wrong}</p> : null}
      <div className="s-field">
        <label htmlFor={`${id}u`}>Username</label>
        <input
          id={`${id}u`}
          name="username"
          className="s-input"
          required
          value={username}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="The name we gave you"
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>
      <div className="s-field">
        <label htmlFor={`${id}p`}>Password</label>
        <div className="s-pass">
          <input id={`${id}p`} name="password" className="s-input" required type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide the password" : "Show the password"}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="s-say s-say-bad">
          {error}
        </p>
      ) : null}
      <button type="submit" className="s-btn s-btn-hot s-btn-wide" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
