"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AdminIcon } from "./AdminIcon";
import { mayLeave } from "./adminLive";

/**
 * A small thing opened over its list: a bus, an area, a shop. It comes from
 * the right on a computer and from the foot of a phone, and the list stays
 * where it was behind it. Things with more to them (a venue, an event, a
 * stay) have a page of their own instead.
 */
export function Panel({ title, note, onClose, children }: { title: string; note?: ReactNode; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current && !box.current.open) box.current.showModal();
    // On the panel itself, not in its first box: on a phone that would bring the keyboard up over it.
    inner.current?.focus();
  }, []);
  const leave = () => {
    if (mayLeave()) onClose();
  };
  return (
    <dialog
      ref={box}
      className="adm-panel"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      // The browser may close it by itself on a second Escape.
      onClose={onClose}
      onMouseDown={(e) => e.target === box.current && leave()}
    >
      <div ref={inner} className="adm-panel-in" tabIndex={-1}>
        <header className="adm-panel-head">
          <div className="min-w-0 flex-1">
            <h2 className="adm-section-title !text-[18px]">{title}</h2>
            {note ? <div className="mt-0.5 text-[13px] text-mutedbrown">{note}</div> : null}
          </div>
          <button type="button" className="adm-icon-btn" aria-label="Close" onClick={leave}>
            <AdminIcon name="x" size={18} />
          </button>
        </header>
        <div className="adm-panel-body">{children}</div>
      </div>
    </dialog>
  );
}
