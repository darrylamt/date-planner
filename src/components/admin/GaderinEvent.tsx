"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AdminLink } from "./AdminLink";
import { EventOrActivity, WhoCanCome } from "./EventForm";
import { Field, FieldGroup, Tick } from "./Field";
import { SaveBar } from "./SaveBar";
import { cameFrom, useUnsaved } from "./adminLive";
import { changesTo, type Draft } from "./eventDraft";

/**
 * An event read from Gaderin. Its name, date, price, picture and words are
 * written again every night (scrape-gaderin.ts), so a change to them here was
 * undone by morning, and so was switching it off. What Gaderin doesn't say is
 * all there is to fill in, and taking it off is done where the nightly read
 * will see it.
 */
export function GaderinEvent({ slug, ids, url, draft }: { slug: string; ids: string[]; url: string | null; draft: Draft }) {
  const router = useRouter();
  const [saved, setSaved] = useState(draft);
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  useUnsaved(dirty);

  function leave() {
    setSaved(d);
    router.push(cameFrom("/admin/events"));
    router.refresh();
  }
  async function save() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().from("events").update(changesTo(saved, d)).in("id", ids);
    setBusy(false);
    if (error) return setError(error.message);
    leave();
  }
  async function takeOff() {
    if (!window.confirm(`Take “${draft.title}” off Duro!? Its dates go now and Gaderin won't bring it back. You can put it back under Gaderin.`)) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/gaderin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "dismiss", slug, dismissed: true }) });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "That didn't save.");
    leave();
  }

  return (
    <div className="max-w-[820px]">
      <div className="adm-card mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        {draft.image_url ? (
          <span className="adm-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={draft.image_url} alt="" />
          </span>
        ) : null}
        <p className="min-w-[220px] flex-1 text-[14px] leading-relaxed">Read from Gaderin every night, with its date, price, picture and words. Change those on Gaderin.</p>
        <div className="flex flex-wrap gap-2">
          {url ? (
            <a href={url} target="_blank" rel="noopener" className="btn2 btnsm">
              Open it on Gaderin
            </a>
          ) : null}
          <AdminLink href={`/admin/gaderin?show=linked&one=${encodeURIComponent(slug)}`} className="btn2 btnsm">
            Change its venue
          </AdminLink>
        </div>
      </div>

      <FieldGroup title="What Gaderin doesn't say">
        <Field label="Event or activity" help="An event is a night out on its own date: a party, a concert, a festival. An activity is something to book and do: a class, a workshop, bowling.">
          <EventOrActivity value={d.kind === "activity" ? "activity" : "event"} onChange={(kind) => set({ kind })} />
        </Field>
        <Field label="Who can come" help="Only when nobody else may come in.">
          <WhoCanCome value={d.audience} onChange={(audience) => set({ audience })} />
        </Field>
        <Field label="Who to call" help="Shown as soon as you save, for this event only.">
          <input className="inp" inputMode="tel" placeholder="+233" value={d.contact_phone} onChange={(e) => set({ contact_phone: e.target.value })} />
        </Field>
        <Field label="Booking">
          <Tick checked={d.reservation_required} onChange={(reservation_required) => set({ reservation_required })}>
            You have to book
          </Tick>
        </Field>
      </FieldGroup>

      <SaveBar error={error} note={ids.length > 1 ? `Saved to all ${ids.length} dates.` : null}>
        <button type="button" className="btn2 btnsm !text-staletext" disabled={busy} onClick={() => void takeOff()}>
          Take it off Duro!
        </button>
        <button type="button" className="btn btnsm px-7" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? "Saving…" : "Save"}
        </button>
      </SaveBar>
    </div>
  );
}
