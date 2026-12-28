"use client";

import { useEffect, useRef, useState } from "react";
import { trackShare } from "@/lib/shareEvents";

/** The page's one open, counted once, like a shared plan's. */
export function BillView() {
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    trackShare("view", "split");
  }, []);
  return null;
}

/** The MoMo number, large enough to read out, and copied in one tap so nobody retypes it wrong. */
export function CopyNumber({ number }: { number: string }) {
  const [said, setSaid] = useState<"copied" | "no" | null>(null);
  const digits = useRef<HTMLSpanElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(number.replace(/\s+/g, ""));
      setSaid("copied");
      setTimeout(() => setSaid(null), 2500);
    } catch {
      // An app's own browser may not allow it: mark the number instead, for a long press.
      const range = document.createRange();
      if (digits.current) range.selectNodeContents(digits.current);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      setSaid("no");
    }
  }
  return (
    <>
      <div className="s-momo">
        <span ref={digits} className="s-poster">
          {number}
        </span>
        <button type="button" onClick={() => void copy()} className="s-btn">
          {said === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      <p role="status" className="s-soft">
        {said === "no" ? "Your browser won’t let us copy it. It’s marked: press and hold." : "By mobile money."}
      </p>
    </>
  );
}
