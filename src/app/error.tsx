"use client";

import { useEffect } from "react";
import { Site } from "@/components/site/Site";

/** A page that broke while it was being made. Trying again is usually enough: most of these are a read that timed out. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Site>
      <div className="s-wrap s-lost">
        <h1 className="s-h1">Something broke on our side</h1>
        <p className="s-lede">It isn’t your phone and it isn’t the link. Trying again usually does it.</p>
        <button type="button" className="s-btn" onClick={reset}>
          Try again
        </button>
        <p className="s-note">
          Still here?{" "}
          <a className="s-link" href={`mailto:hello@duroplans.com?subject=${encodeURIComponent(`A page broke${error.digest ? ` (${error.digest})` : ""}`)}`}>
            Tell us
          </a>{" "}
          and we’ll fix it.
        </p>
      </div>
    </Site>
  );
}
