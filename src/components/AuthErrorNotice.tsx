"use client";

import { useEffect, useState } from "react";

/**
 * Surfaces auth errors that Supabase returns by redirect.
 *
 * Supabase reports these twice, once in the query string and once in the hash
 * fragment, and a hash is invisible to the server, so this has to run on the
 * client. Without it a failed reset link lands on a page with no explanation
 * at all, which is exactly when someone needs one.
 *
 * `away` is for a page with nowhere to sign in on it: the way there is given.
 */
export function AuthErrorNotice({ away = false }: { away?: boolean }) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const fromQuery = new URLSearchParams(window.location.search);
    const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, ""));

    const code = fromQuery.get("error_code") ?? fromHash.get("error_code");
    const description =
      fromQuery.get("error_description") ?? fromHash.get("error_description");

    if (!code && !description) return;

    setMessage(explain(code, description));

    // Clear the error out of the URL so a refresh does not resurrect it.
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    window.history.replaceState({}, "", url.toString());
  }, []);

  if (!message) return null;

  return (
    <div role="alert" className="s-say s-say-bad">
      <strong>That link didn’t work</strong>
      <p>
        {message}
        {away ? (
          <>
            {" "}
            <a href="/login" className="s-link">
              Go to sign in
            </a>
          </>
        ) : null}
      </p>
    </div>
  );
}

function explain(code: string | null, description: string | null): string {
  if (code === "otp_expired") {
    return "It had already been used, or had expired: each works once, and for a short while. Ask for a fresh one in the app, or here. If it keeps happening, your email provider may be opening links before you do.";
  }
  if (code === "access_denied") {
    return "The link was rejected. Ask for a fresh one in the app, or here.";
  }
  return description?.replace(/\+/g, " ") ?? "Ask for a fresh one in the app, or here.";
}
