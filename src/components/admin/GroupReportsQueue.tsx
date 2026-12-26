"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type QueueReport = {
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
const DOING: Record<Action, string> = { show: "Leaving it up…", remove: "Removing…", eject: "Removing them…" };
const DONE: Record<Action, string> = { show: "Left up.", remove: "Removed.", eject: "Message removed, and they are out of the group." };

/* Each reported message with what can be done about it; busy, then done or the reason. */
export function GroupReportsQueue({ items }: { items: QueueReport[] }) {
  const router = useRouter();
  const [state, setState] = useState<Record<number, string>>({});
  async function act(id: number, action: Action) {
    setState((s) => ({ ...s, [id]: DOING[action] }));
    const res = await fetch("/api/admin/groups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => null);
    const why = res && !res.ok ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error : null;
    setState((s) => ({ ...s, [id]: res?.ok ? DONE[action] : (why ?? "That didn't work. Try again.") }));
    if (res?.ok) router.refresh();
  }
  if (!items.length) return <p className="mt-6 text-mutedbrown">Nothing waiting.</p>;
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((r) => {
        const busy = Boolean(state[r.id]?.endsWith("…"));
        return (
          <li key={r.id} className="rounded-card border border-line p-4">
            <div className="text-[13px] text-mutedbrown">
              In {r.group} · by {r.author} · reported {new Date(r.since).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </div>
            <p className="mt-1 whitespace-pre-line break-words text-[15px]">{r.words}</p>
            <div className="mt-1 text-[13px] font-semibold text-flame">
              {r.status === "held" ? "Hidden from the group until you decide" : r.status === "removed" ? "Already taken back" : "Still showing in the group"}
              {` · ${r.reports} report${r.reports === 1 ? "" : "s"}`}
            </div>
            {r.reasons.length ? <div className="text-[13px] text-mutedbrown">Reports say: {r.reasons.join(" · ")}</div> : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btnsm px-5" disabled={busy} onClick={() => void act(r.id, "show")}>
                {r.status === "removed" ? "Nothing more to do" : "It's fine, leave it up"}
              </button>
              {r.status !== "removed" ? (
                <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act(r.id, "remove")}>
                  Remove it
                </button>
              ) : null}
              {!r.byDuro ? (
                <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act(r.id, "eject")}>
                  {r.status === "removed" ? "Put them out of the group" : "Remove it and put them out of the group"}
                </button>
              ) : null}
              {state[r.id] ? <span className="text-[13px] text-mutedbrown">{state[r.id]}</span> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
