"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminIcon } from "./AdminIcon";

/**
 * In place of a page that couldn't be read, with the way to ask again. Until
 * 27 Dec 2026 a read that failed gave Next's own bare screen, menu and all
 * gone, with nothing to press.
 */
export function DidNotLoad({ reset }: { reset?: () => void }) {
  const router = useRouter();
  const [trying, start] = useTransition();
  // The page is asked for again and shown once it is here; without a `reset` there is no page to put back, so all of it is.
  const again = () => (reset ? start(() => (router.refresh(), reset())) : window.location.reload());
  return (
    <div className="adm-empty" role="alert">
      <span>
        <AdminIcon name="alert" size={16} />
      </span>
      <span className="mr-auto">This didn&rsquo;t load.</span>
      <button type="button" className="btn2" disabled={trying} onClick={again}>
        {trying ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
