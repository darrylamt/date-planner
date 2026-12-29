"use client";

import Link from "next/link";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";

/**
 * A cake or flower shop asks to be listed. Nothing goes live from here: an
 * admin reads it, checks the shop, and approving it creates their login.
 * No photo upload, because uploads need an account; their Instagram does
 * that job until they sign in.
 */
export function ApplyForm() {
  const [f, setF] = useState({
    businessName: "",
    kind: "" as "" | "cake" | "flowers",
    contactName: "",
    phone: "",
    whatsappPhone: "",
    instagramHandle: "",
    area: "",
    note: "",
    website: "", // a field people never see; bots fill it
  });
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((cur) => ({ ...cur, [k]: v }));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (f.businessName.trim().length < 2) return setError("What is your shop called?");
    if (!f.kind) return setError("Do you sell cakes or flowers?");
    if (f.phone.trim().length < 9) return setError("Add a phone number we can reach you on.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/vendor/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(f),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("That did not send. Check your connection and try again.");
    setSent(true);
    window.scrollTo({ top: 0 });
  }

  if (sent) {
    return (
      <div role="status" className="s-door-said">
        <h2 className="s-h2">Thank you</h2>
        <p className="s-lede">
          We will look at {f.businessName.trim()} and get back to you on {f.phone.trim()}, usually within two days. When you are approved, we send you a login to add your {f.kind === "cake" ? "cakes" : "bouquets"} and prices.
        </p>
      </div>
    );
  }

  const field = (k: keyof typeof f, label: ReactNode, more: InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div className="s-field">
      <label htmlFor={`${id}${k}`}>{label}</label>
      <input id={`${id}${k}`} className="s-input" value={f[k]} onChange={(e) => set(k, e.target.value)} aria-describedby={hint ? `${id}${k}h` : undefined} {...more} />
      {hint ? (
        <p id={`${id}${k}h`} className="s-note">
          {hint}
        </p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={send}>
      {field("businessName", "Shop name", { autoComplete: "organization", maxLength: 80 })}
      <fieldset className="s-field">
        <legend className="s-label">You sell</legend>
        <div className="s-who">
          {(["cake", "flowers"] as const).map((k) => (
            <label key={k}>
              <input type="radio" name="kind" value={k} checked={f.kind === k} onChange={() => set("kind", k)} />
              <span>{k === "cake" ? "Cakes" : "Flowers"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {field("contactName", "Your name", { autoComplete: "name", maxLength: 80 })}
      {field("phone", "Phone", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "+233 …", maxLength: 30 })}
      {field("whatsappPhone", "WhatsApp, if different", { type: "tel", inputMode: "tel", maxLength: 30 })}
      {field("instagramHandle", "Instagram", { placeholder: "@yourshop", autoCapitalize: "none", autoCorrect: "off", spellCheck: false, maxLength: 60 }, "The quickest way for us to see your work.")}
      {field("area", "Where are you?", { placeholder: "East Legon, Accra", maxLength: 60 })}
      <div className="s-field">
        <label htmlFor={`${id}note`}>Anything else? (optional)</label>
        <textarea id={`${id}note`} className="s-input" maxLength={600} value={f.note} onChange={(e) => set("note", e.target.value)} />
      </div>
      {/* The field people never see. Not "hidden", which a bot knows to leave alone. */}
      <input tabIndex={-1} autoComplete="off" aria-hidden className="s-vh" value={f.website} onChange={(e) => set("website", e.target.value)} />
      {error ? (
        <p role="alert" className="s-say s-say-bad">
          {error}
        </p>
      ) : null}
      <button type="submit" className="s-btn s-btn-hot s-btn-wide" disabled={busy}>
        {busy ? "Sending…" : "Send"}
      </button>
      <p className="s-note">
        Already listed?{" "}
        <Link href="/vendor/login" prefetch={false} className="s-link">
          Sign in
        </Link>
      </p>
    </form>
  );
}
