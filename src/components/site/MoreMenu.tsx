"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** The phone's menu: a details element, so it opens before any script has arrived; this closes it again on a choice, a tap elsewhere or Escape. */
export function MoreMenu({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = box.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node)) {
        d.open = false;
        if (e instanceof KeyboardEvent) d.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details
      ref={box}
      className="s-more"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a") && box.current) box.current.open = false;
      }}
    >
      {children}
    </details>
  );
}
