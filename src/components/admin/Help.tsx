"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The "?": an explanation for whoever wants one, instead of a paragraph for
 * everybody (owner, 27 Dec 2026: "not too many sub texts"). Beside a page's
 * name, and, small, beside a field that needs one.
 */
export function Help({ about, children, small, side }: { about: string; children: React.ReactNode; small?: boolean; side?: "right" }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <span ref={box} className="adm-help" data-small={small ? "" : undefined}>
      <button
        type="button"
        className="adm-help-btn"
        aria-expanded={open}
        aria-label={`About ${about}`}
        onClick={(e) => {
          // Inside a label, the press would also land on the field.
          e.preventDefault();
          setOpen((o) => !o);
        }}
      >
        ?
      </button>
      {open ? (
        <span role="note" className="adm-help-card" data-side={side}>
          {children}
        </span>
      ) : null}
    </span>
  );
}
