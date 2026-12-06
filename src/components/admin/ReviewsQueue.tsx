"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type QueueReview = {
  id: string;
  venue: string;
  author: string;
  body: string;
  status: string;
  held_reason: string | null;
  reports: number;
  reasons: string[];
  created_at: string;
};

/* Each held or reported review with Show or Remove; busy, then Done or the reason. */
export function ReviewsQueue({ items }: { items: QueueReview[] }) {
  const router = useRouter();
  const [state, setState] = useState<Record<string, string>>({});
  async function act(id: string, action: "show" | "remove") {
    setState((s) => ({ ...s, [id]: action === "show" ? "Showing…" : "Removing…" }));
    const res = await fetch("/api/admin/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => null);
    setState((s) => ({ ...s, [id]: res?.ok ? (action === "show" ? "Shown." : "Removed.") : "That didn't work. Try again." }));
    if (res?.ok) router.refresh();
  }
  if (!items.length) return <p className="mt-3 text-mutedbrown">Nothing waiting.</p>;
  return (
    <ul className="mt-3 grid gap-3">
      {items.map((r) => (
        <li key={r.id} className="rounded-card border border-line p-4">
          <div className="text-[13px] text-mutedbrown">
            {r.venue} · by {r.author} · {new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          </div>
          <p className="mt-1 whitespace-pre-line text-[15px]">{r.body}</p>
          <div className="mt-1 text-[13px] font-semibold text-flame">
            {r.status === "held" ? `Held: ${r.held_reason ?? "for review"}` : r.status === "removed" ? "Removed" : "Showing"}
            {r.reports ? ` · ${r.reports} report${r.reports === 1 ? "" : "s"}` : ""}
          </div>
          {r.reasons.length ? <div className="text-[13px] text-mutedbrown">Reports say: {r.reasons.join(" · ")}</div> : null}
          <div className="mt-2 flex items-center gap-2">
            <button type="button" className="btn btnsm px-5" disabled={Boolean(state[r.id]?.endsWith("…"))} onClick={() => void act(r.id, "show")}>
              Show it
            </button>
            <button type="button" className="btn2 btnsm" disabled={Boolean(state[r.id]?.endsWith("…"))} onClick={() => void act(r.id, "remove")}>
              Remove it
            </button>
            {state[r.id] ? <span className="text-[13px] text-mutedbrown">{state[r.id]}</span> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
