"use client";

import { useEffect, useRef, useState } from "react";

/** Where it starts from the "?", as .adm-help-card has it. */
const CARD_LEFT = -12;

/**
 * Keeps the card on the screen, and inside the panel it is in: beside a long
 * title on a phone it ran off the right-hand edge (28 Dec 2026).
 */
function keepIn(card: HTMLSpanElement | null) {
  const from = card?.parentElement?.getBoundingClientRect();
  if (!card || !from) return;
  const room = (card.closest(".adm-panel-in") ?? document.documentElement).getBoundingClientRect();
  const over = from.left + CARD_LEFT + card.offsetWidth - (room.right - 12);
  if (over > 0) card.style.left = `${CARD_LEFT - over}px`;
  // Above the "?" where there is no room under it, on a phone counting the bar at the foot.
  const foot = window.innerHeight - (document.querySelector<HTMLElement>(".adm-bottombar")?.offsetHeight ?? 0);
  const tall = card.offsetHeight + 16;
  if (from.bottom + tall > foot && from.top > tall) card.dataset.up = "";
}

/**
 * The "?": an explanation for whoever wants one, instead of a paragraph for
 * everybody (owner, 27 Dec 2026: "not too many sub texts"). Beside a page's
 * name, and, small, beside a field that needs one.
 */
export function Help({ about, children, small }: { about: string; children: React.ReactNode; small?: boolean }) {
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
        <span ref={keepIn} role="note" className="adm-help-card">
          {children}
        </span>
      ) : null}
    </span>
  );
}
