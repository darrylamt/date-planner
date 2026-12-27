"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "./Card";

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

/** Reviews, each with Show or Remove. One that is already showing can only be removed. */
export function ReviewsQueue({ items }: { items: QueueReview[] }) {
  const router = useRouter();
  const [state, setState] = useState<Record<string, string>>({});
  async function act(id: string, action: "show" | "remove") {
    setState((s) => ({ ...s, [id]: "…" }));
    const res = await fetch("/api/admin/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => null);
    setState((s) => ({ ...s, [id]: res?.ok ? "" : "That didn't work. Try again." }));
    if (res?.ok) router.refresh();
  }
  return (
    <div className="grid gap-3">
      {items.map((r) => {
        const busy = state[r.id] === "…";
        const held = r.status === "held";
        return (
          <Card
            key={r.id}
            title={r.venue}
            when={r.created_at}
            tag={held ? `Hidden: ${r.held_reason ?? "to check"}` : r.reports ? `Reported ${r.reports === 1 ? "once" : `${r.reports} times`}` : null}
            alert={held || r.reports > 0}
            actions={
              <>
                {held || r.reports ? (
                  <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act(r.id, "show")}>
                    {held ? "Show it" : "Keep it"}
                  </button>
                ) : null}
                <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act(r.id, "remove")}>
                  Remove it
                </button>
                {state[r.id] && !busy ? <span className="text-[13px] text-staletext">{state[r.id]}</span> : null}
              </>
            }
          >
            <p className="mt-2 whitespace-pre-line break-words text-[15px]">{r.body}</p>
            <p className="mt-1.5 text-[13px] text-mutedbrown">
              {r.author}
              {r.reasons.length ? ` · “${r.reasons.join("”, “")}”` : ""}
            </p>
          </Card>
        );
      })}
    </div>
  );
}
