"use client";

import { useState, type ReactNode } from "react";

export type InboxKind = { id: string; label: string; n: number; body: ReactNode };

/** Everything waiting, one kind under another, or only the kind picked. */
export function InboxKinds({ kinds }: { kinds: InboxKind[] }) {
  const [only, setOnly] = useState<string | null>(null);
  // Answering the last one of a kind empties it: back to everything.
  const picked = kinds.some((k) => k.id === only) ? only : null;
  const total = kinds.reduce((n, k) => n + k.n, 0);
  return (
    <>
      {kinds.length > 1 ? (
        <div className="adm-pills mb-5" role="group" aria-label="Show">
          <button type="button" className="adm-pill" aria-pressed={!picked} onClick={() => setOnly(null)}>
            All <b>{total}</b>
          </button>
          {kinds.map((k) => (
            <button key={k.id} type="button" className="adm-pill" aria-pressed={picked === k.id} onClick={() => setOnly(k.id)}>
              {k.label} <b>{k.n}</b>
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid max-w-[860px] gap-8">
        {kinds
          .filter((k) => !picked || k.id === picked)
          .map((k) => (
            <section key={k.id}>
              <h2 className="adm-section-title mb-3">{k.label}</h2>
              {k.body}
            </section>
          ))}
      </div>
    </>
  );
}
