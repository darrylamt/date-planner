"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Door } from "@/components/site/Door";
import { createClient } from "@/lib/supabase/client";
import type { Sky } from "@/lib/sky";

const MIN_PASSWORD = 6;

/**
 * Where a password-reset link lands. /auth/callback has already exchanged the
 * recovery code for a session by this point, so the visitor is momentarily
 * signed in purely to set a new password.
 *
 * This is also the route an account created via magic link uses to get a
 * password for the first time, those accounts have none.
 */
export function NewPassword({ sky }: { sky: Sky }) {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setAuthed(Boolean(data.session)))
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError("Those two passwords don’t match.");
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(err.message || "Could not set the password.");
    setDone(true);
  }

  if (done) {
    /*
     * The page stays where it is. Most people reaching it got here from a
     * reset email the phone app sent, so the next step is the app; it used to
     * leave for the front page after a second, saying "Taking you to your
     * plans", which this site does not have.
     */
    return (
      <Door sky={sky} title="Your new password is set">
        <div role="status" className="s-door-said">
          <p className="s-lede">Go back to Duro! on your phone and sign in with it.</p>
          <a href="aduro://" className="s-btn s-btn-hot s-only-app">
            Open Duro!
          </a>
          <Link href="/" prefetch={false} className="s-link">
            Go to the front page
          </Link>
        </div>
      </Door>
    );
  }

  if (ready && !authed) {
    return (
      <Door sky={sky} title="That link has run out">
        <div className="s-door-said">
          <p className="s-lede">A reset link works once, and for a short while. Ask for a fresh one with “Forgot your password?” on the next page.</p>
          <Link href="/login" prefetch={false} className="s-btn">
            Go to sign in
          </Link>
        </div>
      </Door>
    );
  }

  return (
    <Door sky={sky} title="Set a new password">
      <form onSubmit={submit}>
        <div className="s-field">
          <label htmlFor="new-password">New password</label>
          <input id="new-password" name="new-password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" className="s-input" placeholder={`At least ${MIN_PASSWORD} characters`} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="s-field">
          <label htmlFor="new-password-again">The same again</label>
          <input id="new-password-again" name="new-password-again" type="password" required autoComplete="new-password" className="s-input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error ? (
          <p role="alert" className="s-say s-say-bad">
            {error}
          </p>
        ) : null}
        <button type="submit" className="s-btn s-btn-hot s-btn-wide" disabled={busy || !ready}>
          {!ready ? "One moment…" : busy ? "Saving…" : "Save password"}
        </button>
      </form>
    </Door>
  );
}
