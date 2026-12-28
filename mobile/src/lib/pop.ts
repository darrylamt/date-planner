import type { ReactNode, RefObject } from "react";
import { ActionSheetIOS, Alert, Platform, type AlertButton, type View } from "react-native";
import type { SymbolViewProps } from "expo-symbols";
import type { Person } from "./rooms";

/*
 * Every popup in the app (owner, 28 Dec 2026: "the popups like when i tap on
 * the + or the three dots by someone's name should be custom made").
 *
 * They were the phone's own action sheets and alerts. Now they are drawn by
 * PopLayer (components/Pop.tsx) in the app's look: a menu springs from what
 * was tapped, and a question or a piece of news rises as a card.
 *
 * The phone's own are still here for one case: when no layer can show it (the
 * sign-in screen is a native modal over all of them), the system asks
 * instead, so a question is never put where nobody can see it.
 */

export interface PopAction {
  text: string;
  /** What it does, in a few words, under its name. */
  sub?: string;
  icon?: SymbolViewProps["name"];
  /** A drawing in place of the icon: Duro's orb. */
  art?: ReactNode;
  onPress: () => void;
  destructive?: boolean;
  /** The one in use now, ticked. */
  chosen?: boolean;
}

/** A place on the screen, for a menu to spring from. */
export interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Pop {
  title: string;
  message?: string;
  /** None is news: it is read, and closed. */
  actions: PopAction[];
  /** The way out of a card. A menu has none: tapping anywhere else shuts it. */
  cancel?: string;
  /** Springs from here, or from where the finger just was. Left out, it is a card. */
  from?: Spot | "touch" | null;
  /** Whose menu it is: their face and name go at the top. */
  who?: Person;
  /** However it was closed. */
  onClose?: () => void;
}

/** Something that can draw a popup: the whole app's layer, or an open sheet's. False when it cannot just now. */
type Layer = (pop: Pop) => boolean;
const layers: Layer[] = [];
export function addLayer(layer: Layer): () => void {
  layers.push(layer);
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
  };
}

/** The topmost layer, or nobody: an open sheet covers the app's own, so a popup drawn there would not be seen. */
const drawn = (pop: Pop): boolean => layers[layers.length - 1]?.(pop) ?? false;

/** A choice of what to do next: a menu when it is given somewhere to spring from, a card otherwise. */
export function chooseAction(pop: Pop) {
  if (!drawn(pop)) system(pop);
}

/** News, or a yes or no. Takes what Alert.alert takes. */
export function notice(title: string, message?: string, buttons?: AlertButton[]) {
  const out = buttons?.find((b) => b.style === "cancel");
  const rest = (buttons ?? []).filter((b) => b !== out);
  const actions = rest.map((b) => ({ text: b.text ?? "OK", destructive: b.style === "destructive", onPress: () => b.onPress?.() }));
  if (!drawn({ title, message, actions, cancel: out?.text ?? (actions.length ? "Cancel" : "OK") })) Alert.alert(title, message, buttons);
}

/* ── where from ───────────────────────────────────────────────────────── */

let touch = { x: 0, y: 0, at: 0 };
/** Every touch anywhere in the app, noted by its outermost view. */
export function noteTouch(x: number, y: number) {
  touch = { x, y, at: Date.now() };
}
/** Where the finger went down for this. Nothing when it was long ago: VoiceOver opens things without touching them. */
export function lastTouch(): Spot | null {
  return Date.now() - touch.at < 1500 ? { x: touch.x - 1, y: touch.y - 1, width: 2, height: 2 } : null;
}

/** Where something is on the screen, for a menu to spring from. Always answers, with null if it cannot tell. */
export function spotOf(ref: RefObject<View | null>, then: (spot: Spot | null) => void) {
  let answered = false;
  const answer = (spot: Spot | null) => {
    if (answered) return;
    answered = true;
    then(spot);
  };
  if (!ref.current) return answer(null);
  ref.current.measureInWindow((x, y, width, height) => answer(Number.isFinite(x) && Number.isFinite(y) && width > 0 ? { x, y, width, height } : null));
  setTimeout(() => answer(null), 100);
}

/* ── the phone's own ──────────────────────────────────────────────────── */

/** UIKit is still taking its sheet down when it reports the choice, and drops a second one put up before it has. */
const LEAVING = 380;

function system({ title, message, actions, cancel = "Cancel", onClose }: Pop) {
  const chosen = (a?: PopAction) => {
    onClose?.();
    if (a) setTimeout(a.onPress, LEAVING);
  };
  if (Platform.OS === "ios" && actions.length) {
    const options = [...actions.map((a) => a.text), cancel];
    return ActionSheetIOS.showActionSheetWithOptions(
      { title, message, options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: actions.flatMap((a, i) => (a.destructive ? [i] : [])) },
      (index) => chosen(actions[index])
    );
  }
  Alert.alert(title, message, [
    ...actions.map((a) => ({ text: a.text, onPress: () => chosen(a), style: a.destructive ? ("destructive" as const) : ("default" as const) })),
    { text: cancel, style: "cancel" as const, onPress: () => chosen() },
  ]);
}
