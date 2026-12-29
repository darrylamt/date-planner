"use client";

import { useState } from "react";
import { figure } from "@/components/site/Price";

type Plan = "yearly" | "monthly";

/** The two plans, each a button straight to Paystack's checkout. */
export function SubscribeButtons({ monthly, yearly }: { monthly: number | null; yearly: number | null }) {
  const [busy, setBusy] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(plan: Plan) {
    if (busy) return;
    setBusy(plan);
    setError(null);
    try {
      const res = await fetch("/api/paystack/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
      const j = (await res.json()) as { url?: string; message?: string; error?: string };
      if (j.url) {
        window.location.href = j.url;
        return;
      }
      setError(j.message ?? (j.error === "sign_in_required" ? "Please sign in again." : j.error === "too_many" ? "That’s a lot of tries in a short time. Give it a few minutes." : "Something went wrong. Please try again."));
    } catch {
      setError("We couldn’t reach the payment page. Check your connection and try again.");
    }
    setBusy(null);
  }

  // To the pesewa, so "about" is said only when the year doesn't divide by twelve.
  const each = yearly ? Math.round((yearly / 12) * 100) / 100 : null;
  const saving = monthly && yearly ? Math.round((1 - yearly / (monthly * 12)) * 100) : 0;
  const says: Record<Plan, string | null> = {
    yearly: each ? `${each * 12 === yearly ? "" : "About "}GHS ${figure(each)} a month${saving > 0 ? `. You save ${saving}%` : ""}` : null,
    monthly: null,
  };

  return (
    <>
      {(["yearly", "monthly"] as const).map((plan) => {
        const price = plan === "yearly" ? yearly : monthly;
        return (
          <button key={plan} type="button" onClick={() => void start(plan)} disabled={busy !== null} className={`s-buy ${plan === "monthly" ? "s-buy-line" : ""}`}>
            <span>
              <b>{plan === "yearly" ? "A year" : "A month"}</b>
              {busy === plan ? <small>Opening the payment page…</small> : says[plan] ? <small>{says[plan]}</small> : null}
            </span>
            {price ? (
              <span className="s-poster">
                <small>GHS</small> {figure(price)}
              </span>
            ) : null}
          </button>
        );
      })}
      {error ? (
        <p role="alert" className="s-say s-say-bad">
          {error}
        </p>
      ) : null}
    </>
  );
}
