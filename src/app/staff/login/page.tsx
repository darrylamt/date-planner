"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { staffEmail } from "@/lib/staffRoles";
import { Logo } from "@/components/Logo";

/**
 * The door for staff logins (0095): a username and password, handed over
 * from /admin/team. The owner's own admin account signs in the usual way,
 * linked below. Lands on /admin, which sends each login to its own desk.
 */
export default function StaffLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().auth.signInWithPassword({ email: staffEmail(username), password });
    if (err) {
      setBusy(false);
      // Never "no such username": that would say which logins exist.
      return setError("That username and password do not match.");
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="admin flex min-h-screen items-center justify-center px-4">
      <main className="w-full max-w-[380px]">
        <div className="mb-5 flex items-center gap-2">
          <Logo size={22} href={null} />
          <span className="adm-brand-tag">Team</span>
        </div>
        <Suspense fallback={null}>
          <Why />
        </Suspense>
        <form onSubmit={signIn} className="card p-6">
          <h1 className="!text-[22px]">Sign in</h1>
          <label className="mt-5 block">
            <span className="flbl">Username</span>
            <input
              className="inp"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value.trim().toLowerCase())}
            />
          </label>
          <label className="mt-3 block">
            <span className="flbl">Password</span>
            <input className="inp" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error ? (
            <p role="alert" className="mt-3 text-[14px] text-staletext">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn mt-5 w-full" disabled={busy || !username || !password}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-center text-[13.5px] text-mutedbrown">
          The owner?{" "}
          <Link href="/login?next=/admin" className="font-semibold underline">
            Sign in with your own account
          </Link>
        </p>
      </main>
    </div>
  );
}

/** For somebody who is signed in already, as somebody the admin isn't open to (wayIn, staff.ts). */
function Why() {
  if (useSearchParams().get("why") !== "access") return null;
  return <p className="mb-4 text-[14px]">The account you&apos;re signed in with can&apos;t open the admin.</p>;
}
