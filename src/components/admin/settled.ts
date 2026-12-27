import { useReducer } from "react";

const kept = new WeakMap<object, Map<string, unknown>>();

/**
 * What was done about each line of a queue since its rows were read, so a
 * line stays where it is, dimmed, and says so. If it left, the next one would
 * slide under the button, and a second press meant for the first would settle
 * one nobody had looked at.
 *
 * Kept by the rows themselves: coming back to a page the browser still holds
 * brings the very same rows, and a fresh read brings new ones.
 */
export function useSettled<T>(rows: object): { of: (id: string) => T | undefined; settle: (id: string, what: T) => void } {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  return {
    of: (id) => kept.get(rows)?.get(id) as T | undefined,
    settle: (id, what) => {
      kept.set(rows, (kept.get(rows) ?? new Map<string, unknown>()).set(id, what));
      redraw();
    },
  };
}
