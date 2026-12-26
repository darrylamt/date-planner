/**
 * Work that carries on after the reply has gone.
 *
 * A message in a group should land the moment it is saved, not after eleven
 * phones have been told about it, and Duro's answer to a group takes seconds
 * that nobody's request should hang on. Vercel stops a function once it has
 * replied unless it is handed the unfinished work, which is what waitUntil
 * is: read here the way its own @vercel/functions package reads it, without
 * the package, whose current version wants a newer Node than this project.
 *
 * Anywhere waitUntil is missing (a laptop, a test, a change at Vercel) the
 * work is simply waited for: slower, and never lost. So: `await background(…)`.
 */
export async function background(work: () => Promise<unknown>): Promise<void> {
  const done = work().catch((e) => console.error("background work failed", e));
  const context = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined } | undefined>)[
    Symbol.for("@vercel/request-context")
  ];
  const waitUntil = context?.get?.()?.waitUntil;
  if (waitUntil) waitUntil(done);
  else await done;
}
