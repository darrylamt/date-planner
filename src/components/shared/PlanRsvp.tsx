"use client";

import { useEffect, useId, useState } from "react";
import { confetti } from "@/components/fx/motion";
import { StoreButton } from "@/components/StoreButton";
import { storeLink } from "@/lib/links";
import { PAPER } from "./PlanLive";

/**
 * "Are you in?" on a shared plan (0107, owner 12 Nov 2026).
 *
 * In thirty days shared plans were opened 31 times and nobody did anything
 * next, because the page asked nothing of the person it was sent to. An
 * invitation is answered: one tap says yes, the planner's phone is told, and
 * the answer is the first reason this person has to want the app.
 *
 * The answer is kept in this browser too, so coming back shows what they
 * said and lets them change it. Their name is optional and goes only to the
 * person who made the plan. A message is asked for only when wanted: two empty
 * boxes above the buttons made one tap look like a form.
 */
const VISITOR = "duro.rsvp.visitor";
const NAME = "duro.rsvp.name";

function visitorId(): string {
  try {
    const kept = localStorage.getItem(VISITOR);
    if (kept && /^[A-Za-z0-9_-]{12,64}$/.test(kept)) return kept;
    const made = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(VISITOR, made);
    return made;
  } catch {
    // Private windows: an id for this visit only.
    return Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  }
}

export function PlanRsvp({ slug, day }: { slug: string; day: string }) {
  const id = useId();
  const [answer, setAnswer] = useState<"in" | "cant" | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState<"in" | "cant" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    try {
      const said = localStorage.getItem(`duro.rsvp.${slug}`);
      if (said === "in" || said === "cant") setAnswer(said);
      setName(localStorage.getItem(NAME) ?? "");
    } catch {
      /* nothing remembered */
    }
  }, [slug]);

  async function send(next: "in" | "cant") {
    if (busy) return;
    setBusy(next);
    setError(null);
    try {
      const res = await fetch("/api/plan-response", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, answer: next, name: name.trim() || undefined, note: note.trim() || undefined, visitor: visitorId() }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!json?.ok) {
        setError(json?.message ?? "That didn’t send. Try again.");
        return;
      }
      setAnswer(next);
      setChanging(false);
      try {
        localStorage.setItem(`duro.rsvp.${slug}`, next);
        if (name.trim()) localStorage.setItem(NAME, name.trim());
      } catch {
        /* not remembered; the answer still went */
      }
      if (next === "in" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) confetti(PAPER, "top");
    } catch {
      setError("That didn’t send. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  if (answer && !changing) {
    return (
      <div className="s-rsvp" role="status">
        <p className="s-poster s-rsvp-h">{answer === "in" ? `You’re in. See you ${day}.` : "Sorry you can’t make it."}</p>
        <p className="s-soft">Whoever planned this has been told.</p>
        {answer === "in" ? (
          <StoreButton href={storeLink("shared_plan")} page="shared_plan" slug={slug} className="s-btn s-btn-wide">
            Plan the next one in Duro!
          </StoreButton>
        ) : null}
        <button type="button" onClick={() => setChanging(true)} className="s-text-btn">
          Change my answer
        </button>
      </div>
    );
  }

  return (
    <form
      className="s-rsvp"
      onSubmit={(e) => {
        // Return on a phone puts the keyboard away. It must not answer for them: only the two buttons do.
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <h2 className="s-poster s-rsvp-h">Are you in?</h2>
      <div className="s-field">
        <label htmlFor={`${id}name`}>Your name</label>
        <input
          id={`${id}name`}
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          placeholder="So they know it’s you"
          autoComplete="given-name"
          enterKeyHint="done"
          className="s-input"
        />
      </div>
      {writing ? (
        <div className="s-field">
          <label htmlFor={`${id}note`}>Your message</label>
          <input id={`${id}note`} value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} placeholder="Running late, bringing a friend…" enterKeyHint="done" autoFocus className="s-input" />
        </div>
      ) : null}
      <div className="s-rsvp-acts">
        <button type="button" onClick={() => void send("in")} disabled={busy != null} className="s-btn s-btn-hot">
          {busy === "in" ? "Sending…" : "I’m in"}
        </button>
        <button type="button" onClick={() => void send("cant")} disabled={busy != null} className="s-btn s-btn-line">
          {busy === "cant" ? "Sending…" : "Can’t make it"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="s-say s-say-bad">
          {error}
        </p>
      ) : null}
      {writing ? null : (
        <button type="button" onClick={() => setWriting(true)} className="s-text-btn">
          Add a message
        </button>
      )}
    </form>
  );
}
