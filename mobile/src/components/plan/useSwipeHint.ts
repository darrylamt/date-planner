import { useCallback, useEffect, useRef, useState } from "react";
import { Easing, ReduceMotion, cancelAnimation, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import AsyncStorage from "@react-native-async-storage/async-storage";

/*
 * A plan shows that it can be swiped (owner, 2 Jan 2027, who asked for an
 * animation that does): the stop on the screen slides over so that the next
 * one looks in, and back. Twice at most each time a plan is opened, never
 * again once a finger has touched it, and not at all for somebody who has
 * swiped between stops in three plans already.
 *
 * It plays whatever the phone is set to about motion: it is there to tell
 * somebody something, and it is small.
 */

const KEY = "duro.plan-swipes.v1";
const ENOUGH = 3;
/** How much of the next stop is seen, as a part of the screen. */
export const PEEK = 0.2;
const FIRST = 1000;
/** When the next stop's picture is slow to come. */
const AT_LATEST = 2600;
const AGAIN = 5600;

// Read once each time the app is opened.
let swipes: number | null = null;

export function useSwipeHint({ on, ready }: { /** There is something to swipe to, and nothing else going on. */ on: boolean; /** The next stop is there to be seen. */ ready: boolean }): {
  peek: SharedValue<number>;
  /** A finger is on the page. */
  touched: () => void;
  /** They went from one stop to another with it. */
  swiped: () => void;
  /** Whether they still need telling. Null until it is known. */
  needed: boolean | null;
} {
  const peek = useSharedValue(0);
  const [needed, setNeeded] = useState<boolean | null>(swipes === null ? null : swipes < ENOUGH);
  const [quiet, setQuiet] = useState(false);
  const counted = useRef(false);
  // When there was first something to swipe to and nothing in the way of it.
  const since = useRef<number | null>(null);

  useEffect(() => {
    if (swipes !== null) return;
    let live = true;
    AsyncStorage.getItem(KEY)
      .then((v) => (swipes = Number(v) || 0))
      .catch(() => (swipes = 0))
      .finally(() => live && setNeeded(swipes! < ENOUGH));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (on) since.current ??= Date.now();
    if (!on || !needed || quiet) return;
    const look = () => {
      peek.value = withSequence(
        ReduceMotion.Never,
        withTiming(PEEK, { duration: 460, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never }),
        withDelay(190, withTiming(0, { duration: 620, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.Never }), ReduceMotion.Never)
      );
    };
    const gone = Date.now() - since.current!;
    const first = Math.max(200, (ready ? FIRST : AT_LATEST) - gone);
    const a = setTimeout(look, first);
    const b = setTimeout(look, first + AGAIN);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [on, needed, quiet, ready, peek]);

  const touched = useCallback(() => {
    setQuiet((was) => {
      if (!was) {
        cancelAnimation(peek);
        peek.value = withTiming(0, { duration: 140, reduceMotion: ReduceMotion.Never });
      }
      return true;
    });
  }, [peek]);

  const swiped = useCallback(() => {
    if (counted.current) return;
    counted.current = true;
    swipes = (swipes ?? 0) + 1;
    void AsyncStorage.setItem(KEY, String(swipes)).catch(() => undefined);
  }, []);

  return { peek, touched, swiped, needed };
}
