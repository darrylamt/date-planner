"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { confetti } from "@/components/fx/motion";
import { trackShare } from "@/lib/shareEvents";
import { toGo } from "@/lib/toGo";

/*
 * The parts of a shared plan that need the phone: the time left, a surprise
 * showing itself, and counting what the page leads to. Everything else on it
 * is drawn on the server and reads without any script.
 */

/**
 * The time, starting from the server's so the first drawing matches what was
 * sent, then carried on by the phone. A phone a minute or two off is corrected
 * by the difference; a page brought back from a saved copy hours later has an
 * old server time, and there the phone's own clock is the better one.
 */
function useNow(server: number, every = 15_000): number {
  const [now, setNow] = useState(server);
  useEffect(() => {
    const off = server - Date.now();
    const ahead = Math.abs(off) < 300_000 ? off : 0;
    const tick = () => setNow(Date.now() + ahead);
    tick();
    const t = setInterval(tick, every);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [server, every]);
  return now;
}

/** Counts the open once, throws the paper for a birthday, and fetches the page again when the next stop of a surprise may be seen. */
export function PlanOpened({ slug, server, revealAt, festive }: { slug: string; server: number; revealAt: number | null; festive: boolean }) {
  // Opened in a browser, which a chat app fetching the preview is not.
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    trackShare("view", "shared_plan", slug);
    if (!festive || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setTimeout(() => confetti(PAPER, "top"), 500);
  }, [slug, festive]);

  const now = useNow(server, 5_000);
  useEffect(() => {
    if (revealAt == null || now < revealAt) return;
    // At most once a minute, should this phone's clock and the server's still disagree.
    const key = `duro.reveal.${slug}`;
    try {
      if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 60_000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      /* private window: go ahead */
    }
    window.location.reload();
  }, [now, revealAt, slug]);
  return null;
}

/** The colours of the hours, as paper. */
export const PAPER = ["#ff8f7e", "#ffd97f", "#b03a5e", "#5f2659", "#ffb547", "#ffffff"];

export function TimeToGo({ server, startsAt, endsAt }: { server: number; startsAt: number; endsAt: number }) {
  const words = toGo(useNow(server), startsAt, endsAt);
  return words ? <span>{words}</span> : null;
}

/** What stands in for a stop that is still a secret. */
export function StillSecret({ server, revealAt }: { server: number; revealAt: number | null }) {
  const now = useNow(server);
  const mins = revealAt == null ? null : Math.ceil((revealAt - now) / 60_000);
  return (
    <p>
      {mins != null && mins > 0 && mins < 60
        ? `This page shows it in ${mins === 1 ? "a minute" : `${mins} minutes`}. Keep it open.`
        : "Where you go next is a secret until it’s time to leave. This page shows it then."}
    </p>
  );
}

export function PlanYourOwn({ slug, className, children }: { slug: string; className?: string; children: ReactNode }) {
  return (
    <Link href={`/get?from=plan&p=${slug}`} prefetch={false} onClick={() => trackShare("plan_your_own", "shared_plan", slug)} className={className}>
      {children}
    </Link>
  );
}
