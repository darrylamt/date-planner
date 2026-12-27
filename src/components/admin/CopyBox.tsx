"use client";

import { useState } from "react";

/** Words to post, and a press that copies them. `short` leaves room for what is under it. */
export function CopyBox({ title, text, short }: { title: string; text: string; short?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="adm-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="adm-section-title">{title}</h2>
        <button
          type="button"
          className="btn btnsm"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className={`mt-3 overflow-auto whitespace-pre-wrap break-words text-[14px] leading-relaxed ${short ? "max-h-[200px]" : "max-h-[420px]"}`}>{text}</p>
    </section>
  );
}
