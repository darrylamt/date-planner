import { useEffect, useState } from "react";
import { ghs } from "./format";

/*
 * What each place costs a head and what is on its menu, worked out on the server (/api/venues/facts, 27 Dec 2026). The
 * price is the figure Durobot quotes. A place we have no price for is not in it, and nothing is printed for it.
 */
const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

/** Free to visit; what it costs to get in; about this much a head; or, where it is our estimate, between two figures. */
export type ListPrice = { free: true } | { entry: number } | { about: number } | { from: number; to: number };
export type Prices = Record<string, ListPrice>;
export interface Facts {
  prices: Prices;
  /** The dishes and drinks it serves, of the ones people look for (dishes.ts), and what else its description says of it. */
  menu: Record<string, string>;
  about: Record<string, string>;
  /** Priced, with too little round it to build an outing of: its page does not offer to (1 Jan 2027). */
  alone: string[];
}

/** They change when a menu does, so one read serves a visit. */
const KEEP_MS = 60 * 60_000;
let kept: { at: number; facts: Facts } | null = null;
let asking: Promise<Facts> | null = null;

async function read(): Promise<Facts> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`${BASE}/api/venues/facts`, { signal: controller.signal });
    if (!res.ok) throw new Error(`facts: ${res.status}`);
    const { prices, menu = {}, about = {}, alone = [] } = (await res.json()) as Partial<Facts>;
    if (!prices || typeof prices !== "object") throw new Error("facts: not a list");
    kept = { at: Date.now(), facts: { prices, menu, about, alone } };
    return kept.facts;
  } finally {
    clearTimeout(timer);
  }
}

/** Nothing, when what is held will do. */
function ask(): Promise<Facts> | null {
  if (!BASE || (kept && Date.now() - kept.at < KEEP_MS)) return null;
  return (asking ??= read().finally(() => {
    asking = null;
  }));
}

/** Asked for now, for a list that is about to want them. */
export const askFacts = (): void => void ask()?.catch(() => undefined);

/** Null until they arrive, and for good if they cannot be had: the list is whole without them. */
export function useFacts(): Facts | null {
  const [facts, setFacts] = useState<Facts | null>(kept?.facts ?? null);
  useEffect(() => {
    let on = true;
    const asked = ask();
    // They may have come since this was first drawn.
    if (!asked) setFacts(kept?.facts ?? null);
    else asked.then((f) => on && setFacts(f)).catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  return facts;
}

/** What a place costs, if that has been read already this visit. */
export const priceNow = (id: string | undefined): ListPrice | null => (id ? (kept?.facts.prices[id] ?? null) : null);

/** "About GHS 158" claims to know it to the cedi. A plate of waakye is left alone: five cedis are a third of it. */
const to5 = (n: number) => (n < 30 ? Math.round(n) : Math.round(n / 5) * 5);

export const priceLine = (p: ListPrice): string =>
  "free" in p ? "Free to visit" : "entry" in p ? `${ghs(p.entry)} to get in` : "about" in p ? `About ${ghs(to5(p.about))} a head` : `Likely ${ghs(to5(p.from))} to ${to5(p.to)}`;

/** What it comes to as one number, for telling cheap from dear, by the figure that is printed. An estimate counts as its middle. */
export const priceOf = (p: ListPrice): number => ("free" in p ? 0 : "entry" in p ? p.entry : "about" in p ? to5(p.about) : (p.from + p.to) / 2);
