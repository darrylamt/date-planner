"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthErrorNotice } from "@/components/AuthErrorNotice";
import { Door } from "@/components/site/Door";
import { createClient } from "@/lib/supabase/client";
import type { Sky } from "@/lib/sky";

/** Supabase's default minimum. Enforced here so the error arrives before the round trip. */
const MIN_PASSWORD = 6;

type Mode = "signin" | "signup" | "forgot";

const TITLE: Record<Mode, string> = { signin: "Sign in", signup: "Create an account", forgot: "Reset your password" };
const BUTTON: Record<Mode, string> = { signin: "Sign in", signup: "Create account", forgot: "Email me a reset link" };

/** Signing in on the website: to run the catalogue, or to buy Pro for the account somebody has in the app. */
export function SignIn({ next, sky, linkError }: { next: string; sky: Sky; linkError: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkError ? "That link didn’t work. Try signing in instead." : null);
  const [notice, setNotice] = useState<string | null>(null);
  const forPro = next.startsWith("/pro");

  const say = {
    signin: forPro ? "With the account you have in the app, so Pro turns on there too." : "Welcome back.",
    signup: forPro ? "Then sign in to the app with it, and Pro is there too." : "You only need an account to save and share plans.",
    forgot: "We’ll email you a link to set a new one.",
  }[mode];

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setNotice(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const supabase = createClient();

    try {
      if (mode === "forgot") {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset`,
        });
        if (err) throw err;
        setNotice(`If an account exists for ${email.trim()}, a reset link is on its way.`);
        return;
      }

      if (mode === "signup") {
        if (password.length < MIN_PASSWORD) {
          setError(`Password must be at least ${MIN_PASSWORD} characters.`);
          return;
        }
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password });
        if (err) throw err;

        // With "Confirm email" on in Supabase, signUp returns a user but no
        // session, the account is not usable until the link is clicked.
        if (!data.session) {
          setNotice(`Almost there. Confirm your address with the link we sent to ${email.trim()}, then sign in.`);
          return;
        }
        router.push(next);
        router.refresh();
        return;
      }

      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) throw err;
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  /*
   * Google and Apple, as in the app, so somebody buying Pro on the website
   * signs in to the account they already have there (owner, 15 Nov 2026).
   * Supabase sends them back through /auth/callback, which finishes the
   * session and continues to `next`.
   */
  async function oauth(provider: "google" | "apple") {
    setError(null);
    setBusy(true);
    const { error: err } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (err) {
      setError(friendlyAuthError(err));
      setBusy(false);
    }
  }

  return (
    <Door sky={sky} title={TITLE[mode]} say={say}>
      <AuthErrorNotice />
      {mode !== "forgot" ? (
        <div className="s-door-with">
          {/* Apple on the web waits for its Services ID and secret in Supabase (owner, 15 Nov 2026). */}
          {process.env.NEXT_PUBLIC_APPLE_WEB_SIGNIN === "1" ? (
            <button type="button" disabled={busy} onClick={() => oauth("apple")} className="s-btn s-btn-wide">
              <svg width="17" height="20" viewBox="0 0 17 20" aria-hidden="true" fill="currentColor">
                <path d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM11.6 3c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5z" />
              </svg>
              Continue with Apple
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={() => oauth("google")} className="s-btn s-btn-line s-btn-wide">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z" />
            </svg>
            Continue with Google
          </button>
          <p className="s-door-or">or with email</p>
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="s-field">
          <label htmlFor="login-email">Email</label>
          <input id="login-email" name="email" inputMode="email" type="email" required autoComplete="email" className="s-input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>

        {mode !== "forgot" ? (
          <div className="s-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              minLength={MIN_PASSWORD}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              className="s-input"
              placeholder={mode === "signup" ? `At least ${MIN_PASSWORD} characters` : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        ) : null}

        {notice ? (
          <p role="status" className="s-say">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="s-say s-say-bad">
            {error}
          </p>
        ) : null}
        <button type="submit" className="s-btn s-btn-hot s-btn-wide" disabled={busy}>
          {busy ? "One moment…" : BUTTON[mode]}
        </button>
      </form>

      <div className="s-door-ways">
        {mode === "signin" ? (
          <>
            <button type="button" className="s-text-btn" onClick={() => switchMode("signup")}>
              Create an account
            </button>
            <button type="button" className="s-text-btn" onClick={() => switchMode("forgot")}>
              Forgot your password?
            </button>
          </>
        ) : (
          <button type="button" className="s-text-btn" onClick={() => switchMode("signin")}>
            Back to sign in
          </button>
        )}
      </div>
    </Door>
  );
}

/** Supabase messages are terse and sometimes leak internals; map the common ones. */
function friendlyAuthError(err: unknown): string {
  const message = (err as { message?: string })?.message ?? "";
  if (/invalid login credentials/i.test(message)) {
    return "That email and password don’t match. If you signed up with a magic link before, use “Forgot your password?” to set one.";
  }
  if (/email not confirmed/i.test(message)) {
    return "Confirm your email address first: the link is in your inbox.";
  }
  if (/already registered|already been registered/i.test(message)) {
    return "There’s already an account with that address. Try signing in.";
  }
  if (/rate limit|too many/i.test(message)) {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (/failed to fetch|network|load failed/i.test(message)) {
    return "We couldn’t connect. Check your internet and try again.";
  }
  return message || "Something went wrong. Try again.";
}
