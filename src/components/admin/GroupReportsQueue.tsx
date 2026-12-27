"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "./Card";

export type GroupReport = {
  id: number;
  group: string;
  author: string;
  byDuro: boolean;
  words: string;
  status: string;
  reports: number;
  reasons: string[];
  since: string;
};

type Action = "show" | "remove" | "eject";

/** Reported group messages, each with what can be done about it. */
export function GroupReportsQueue({ items }: { items: GroupReport[] }) {
  const router = useRouter();
  const [state, setState] = useState<Record<number, string>>({});
  async function act(id: number, action: Action) {
    setState((s) => ({ ...s, [id]: "…" }));
    const res = await fetch("/api/admin/groups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => null);
    const why = res && !res.ok ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error : null;
    setState((s) => ({ ...s, [id]: res?.ok ? "" : (why ?? "That didn't work. Try again.") }));
    if (res?.ok) router.refresh();
  }
  return (
    <div className="grid gap-3">
      {items.map((r) => {
        const busy = state[r.id] === "…";
        const gone = r.status === "removed";
        return (
          <Card
            key={r.id}
            title={r.author}
            when={r.since}
            tag={gone ? "Already taken back" : r.status === "held" ? "Hidden for now" : "Still showing"}
            alert={!gone && r.status !== "held"}
            actions={
              <>
                <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act(r.id, "show")}>
                  {gone ? "Nothing more to do" : "Leave it up"}
                </button>
                {gone ? null : (
                  <button type="button" className="btn btnsm" disabled={busy} onClick={() => void act(r.id, "remove")}>
                    Remove it
                  </button>
                )}
                {r.byDuro ? null : (
                  <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act(r.id, "eject")}>
                    {gone ? "Remove them from the group" : "Remove it and them from the group"}
                  </button>
                )}
                {state[r.id] && !busy ? <span className="text-[13px] text-staletext">{state[r.id]}</span> : null}
              </>
            }
          >
            <p className="mt-2 whitespace-pre-line break-words text-[15px]">{r.words}</p>
            <p className="mt-1.5 text-[13px] text-mutedbrown">
              In {r.group}
              {r.reports > 1 ? ` · ${r.reports} people reported it` : ""}
              {r.reasons.length ? ` · “${r.reasons.join("”, “")}”` : ""}
            </p>
          </Card>
        );
      })}
    </div>
  );
}
