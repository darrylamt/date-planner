import { useEffect, useState, startTransition } from "react";
import { useIsFocused } from "expo-router";

/*
 * What waits while the app's opening plays (components/Opening.tsx).
 *
 * It stumbled as it began, on the owner's phone, and was smooth from there on
 * (2 Jan 2027). Nothing in the name was slow. The app is put together behind
 * it, and that gets in its way twice over: screens are laid on the same thread
 * the name moves on, and what moves it (Reanimated) stops drawing for as long
 * as a change of React's is on its way to the screen. As an app opens they all
 * come at once: an answer from the network for every part of Home, and, on an
 * iPhone, two more tabs that nobody has asked to see.
 *
 * So nothing behind it changes while it moves. Answers wait where they are,
 * and are let in while the name stands still to be read, and at the end. What
 * is not in front waits until the app is. Nobody is kept waiting by it: none
 * of this could be seen before.
 */

/** However it goes, no answer is held back for longer than this. */
const LONGEST = 4_000;

let open = false;
let waiting: (() => void)[] | null = null;
let guard: ReturnType<typeof setTimeout> | undefined;
const heard = new Set<() => void>();

/** The name has played to its end, and the app is in front of them. */
export const isOpen = (): boolean => open;

/** From here until they are let in, answers wait. */
export function holdAnswers(): void {
  if (open || waiting) return;
  waiting = [];
  clearTimeout(guard);
  guard = setTimeout(letAnswersIn, LONGEST);
}

export function letAnswersIn(): void {
  clearTimeout(guard);
  const held = waiting;
  waiting = null;
  held?.forEach((go) => go());
}

/** An answer, and no sooner than the name allows. A refusal waits too: that is drawn as well. */
async function inTurn<T>(asked: Promise<T>): Promise<T> {
  try {
    return await asked;
  } finally {
    while (waiting) await new Promise<void>((go) => waiting?.push(go));
  }
}

const READ = ["json", "text", "arrayBuffer", "blob"] as const;
/** Who they are. Nothing is drawn from it, and what is drawn next has to be asked for with it. */
const WHO = "/auth/v1/";

/**
 * Put in front of the network as the app starts, before anything has been
 * asked of it, and taken away again once the app is open.
 */
function standInFront(): () => void {
  const ask = globalThis.fetch;
  const held = (async (...args: Parameters<typeof fetch>) => {
    const [about] = args;
    if (String(typeof about === "object" && "url" in about ? about.url : about).includes(WHO)) return ask(...args);
    const answer = await inTurn(ask(...args));
    // It comes before what it says does (expo/fetch), so reading it waits its turn as well.
    for (const how of READ) {
      const read = answer[how] as (() => Promise<never>) | undefined;
      if (read) answer[how] = () => inTurn(read.call(answer));
    }
    return answer;
  }) as typeof fetch;
  globalThis.fetch = held;
  return () => {
    // Unless somebody has put theirs in front of this one since.
    if (globalThis.fetch === held) globalThis.fetch = ask;
  };
}
const standAside = standInFront();

/** The app is in front of them. Once for each time it is started. */
export function appOpen(): void {
  if (open) return;
  open = true;
  standAside();
  letAnswersIn();
  const all = [...heard];
  heard.clear();
  all.forEach((go) => go());
}

/** Now, or as soon as the app is in front of them: for what is worth being seen to arrive. Gives back a way to call it off. */
export function whenOpen(go: () => void): () => void {
  if (open) {
    go();
    return () => undefined;
  }
  heard.add(go);
  return () => void heard.delete(go);
}

/* ── how busy the app is ──────────────────────────────────────────────── */

/** Asked for again this soon, which on a phone is its next frame. */
const TICK = 16;
/** Later than this, and something else was going on. */
const ON_TIME = 45;

/** Done when the app has had nothing else to do for `turns` in a row, and after `most` thousandths of a second however busy it is. */
export async function quiet(turns: number, most: number): Promise<void> {
  const from = Date.now();
  let last = from;
  for (let n = 0; n < turns && last - from < most; ) {
    await new Promise<void>((next) => setTimeout(next, TICK));
    const now = Date.now();
    n = now - last < ON_TIME ? n + 1 : 0;
    last = now;
  }
}

/* ── tabs that are not in front ───────────────────────────────────────── */

/**
 * Whether a tab should be drawn yet. An iPhone is given every tab at launch.
 * One that is not in front is drawn `later` thousandths of a second after the
 * app has opened, in between whatever else is going on, so that it is ready
 * when it is wanted; or at once, if it is wanted first.
 */
export function useTabDrawn(later: number): boolean {
  const focused = useIsFocused();
  const [drawn, setDrawn] = useState(focused);
  useEffect(() => {
    if (drawn) return;
    if (focused) return setDrawn(true);
    let soon: ReturnType<typeof setTimeout> | undefined;
    const callOff = whenOpen(() => {
      soon = setTimeout(() => startTransition(() => setDrawn(true)), later);
    });
    return () => {
      callOff();
      clearTimeout(soon);
    };
  }, [drawn, focused, later]);
  return drawn || focused;
}
