"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "./Card";

export interface IssueRow {
  id: string;
  area: string;
  message: string;
  context: Record<string, unknown> | null;
  reporter: string | null;
  reporter_device: string | null;
  created_at: string;
}

const AREA_LABEL: Record<string, string> = {
  chat: "Durobot",
  plan: "Planning",
  account: "Signing in",
  payment: "Paying",
  other: "Something else",
};

/**
 * Problems with the app. Nothing here edits anything but the report's own
 * status: the fix lives in a commit.
 */
export function IssuesReview({ rows }: { rows: IssueRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function act(id: string, action: "actioned" | "dismissed") {
    setBusy(id);
    try {
      const res = await fetch("/api/admin/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, resolution: notes[id] }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "That did not save.");
      setFailed((f) => ({ ...f, [id]: "" }));
      router.refresh();
    } catch (e) {
      setFailed((f) => ({ ...f, [id]: (e as Error).message }));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-3">
      {rows.map((r) => {
        const ctx = (r.context ?? {}) as Record<string, string | undefined>;
        /* What it takes to find it: which screen, which version, which conversation. */
        const trail = [
          ["Screen", ctx.screen],
          ["Phone", ctx.platform],
          ["Version", [ctx.appVersion, ctx.buildNumber ? `(${ctx.buildNumber})` : null].filter(Boolean).join(" ")],
          ["Conversation", ctx.conversationId],
          ["Plan", ctx.planId],
          ["Device", r.reporter_device?.slice(0, 8)],
        ].filter((t): t is [string, string] => Boolean(t[1]));
        return (
          <Card
            key={r.id}
            title={AREA_LABEL[r.area] ?? r.area}
            when={r.created_at}
            actions={
              <>
                <input
                  value={notes[r.id] ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                  placeholder="What was done about it"
                  aria-label="What was done about it"
                  className="inp !h-8 min-w-[180px] max-w-[420px] flex-1"
                />
                <button type="button" onClick={() => void act(r.id, "actioned")} disabled={busy === r.id} className="btn btnsm">
                  Fixed
                </button>
                <button type="button" onClick={() => void act(r.id, "dismissed")} disabled={busy === r.id} className="btn2 btnsm">
                  Ignore
                </button>
                {failed[r.id] ? <span className="text-[13px] text-staletext">{failed[r.id]}</span> : null}
              </>
            }
          >
            {/* Their words, whole: it is the report. */}
            <p className="mt-2 whitespace-pre-wrap break-words text-[15px]">{r.message}</p>
            {ctx.lastError ? <p className="mt-2 rounded-lg bg-sand px-3 py-2 text-[13.5px]">On screen: {ctx.lastError}</p> : null}
            <details className="mt-1.5 text-[13px] text-mutedbrown">
              <summary className="cursor-pointer select-none">{r.reporter ?? "Not signed in"}</summary>
              {trail.length ? trail.map(([k, v]) => <div key={k} className="mt-1 break-all">{`${k}: ${v}`}</div>) : <div className="mt-1">Nothing else was sent with it.</div>}
            </details>
          </Card>
        );
      })}
    </div>
  );
}
