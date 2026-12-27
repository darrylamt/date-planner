import { headers } from "next/headers";

/**
 * Gemini on Google AI Studio's free tier (GEMINI_API_KEY), for the jobs that
 * read pictures and tidy the catalogue: menus, event posters, venue copy.
 *
 * Free rather than Anthropic because these are many small, public-facing
 * reads and the owner found the API spend too high. Free-tier requests may be
 * used by Google to improve its products, so only public material goes
 * through here: menus, posters, venue photos and descriptions. Never what a
 * person types about themselves or someone else; plan copy and Durobot stay
 * where the consent screen says they are.
 *
 * Each model has its own free daily allowance (AI Studio, Oct 2026). The full
 * Flash models read untidy photos best but allow 20 a day each; Flash Lite
 * allows 500 and did as well on test menus; Gemma 4 allows 14,400. A model
 * that is busy or used up hands on to the next, so a call fails only when all
 * of them have. 2.5 Flash is closed to new keys.
 */
export const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemma-4-31b-it",
];

/** Cheaper first, for small text jobs that do not need the best eyes. */
export const GEMINI_LIGHT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemma-4-31b-it", "gemini-3.8-flash"];

/**
 * Whether Google's free tier may be used for whoever is asking.
 *
 * Its terms (in force since 23 March 2026, read 27 Dec 2026) allow only the
 * paid service for people in the European Economic Area, Switzerland and the
 * UK, and Duro is on sale there. Asked wherever a person's own request would
 * reach Gemini: the plan check (planCheck.ts) and what venues and planners
 * have read for them (aiAllowance.ts). The nightly jobs and the scripts serve
 * nobody in particular, and have no country to ask about.
 *
 * Vercel puts the country on every request. With the EU's outermost regions,
 * which are in the Union under country codes of their own. If the key ever
 * moves to a paid plan, set GEMINI_PAID=1 and everybody is checked again.
 */
const PAID_SERVICE_ONLY = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB AX GF GP MF MQ RE YT".split(" ")
);

export function freeTierAllowed(): boolean {
  if (process.env.GEMINI_PAID === "1") return true;
  try {
    return !PAID_SERVICE_ONLY.has((headers().get("x-vercel-ip-country") ?? "").toUpperCase());
  } catch {
    // Not inside a request: a script or a build.
    return true;
  }
}

export type GeminiPart = { inline: { mime: string; data: Buffer } } | { text: string };

export type GeminiResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; reason: "no_key" | "limit" | "failed"; message: string };

export const GEMINI_LIMIT_MESSAGE = "Gemini's free daily limit is used up. It resets at midnight Pacific time (8 am in Accra).";

/** One structured answer: the parts, the instructions, and the JSON schema it must fill. */
export async function geminiJSON<T>({
  parts,
  prompt,
  schema,
  models = GEMINI_MODELS,
  timeoutMs = 45_000,
  deadlineMs,
  retryPauseMs = 0,
}: {
  parts: GeminiPart[];
  prompt: string;
  schema: object;
  models?: string[];
  timeoutMs?: number;
  /**
   * All the models together get this long. A route that stops at 60 seconds
   * gave a slow first model 45 of them and the next one almost nothing, so a
   * read that failed took a minute to say so.
   */
  deadlineMs?: number;
  /** A pause before asking a model a second time, when the list names it twice (a busy 503 passes quickly). */
  retryPauseMs?: number;
}): Promise<GeminiResult<T>> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, reason: "no_key", message: "GEMINI_API_KEY is not set on the server." };

  const content = [
    ...parts.map((p) => ("inline" in p ? { inline_data: { mime_type: p.inline.mime, data: p.inline.data.toString("base64") } } : { text: p.text })),
    { text: prompt },
  ];

  let limited = false;
  const end = deadlineMs ? Date.now() + deadlineMs : Infinity;
  const asked = new Set<string>();
  for (const model of models) {
    if (asked.has(model) && retryPauseMs) await new Promise((r) => setTimeout(r, retryPauseMs));
    asked.add(model);
    const left = end - Date.now();
    if (left < 4000) break;
    // Gemma takes no response schema: the JSON is asked for in words and read the same way.
    const gemma = model.startsWith("gemma");
    const request = gemma
      ? { contents: [{ parts: [...content, { text: `Answer with JSON only, shaped like this schema: ${JSON.stringify(schema)}` }] }], generationConfig: { temperature: 0 } }
      : { contents: [{ parts: content }], generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0 } };
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(Math.min(timeoutMs, left)),
      });
    } catch {
      continue;
    }
    if (res.status === 429) {
      limited = true;
      continue;
    }
    if (!res.ok) continue;
    const json = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    try {
      // A model without a response schema may wrap its JSON in a code fence.
      return { ok: true, data: JSON.parse(text.replace(/^[^{]*/, "").replace(/[^}]*$/, "")) as T, model };
    } catch {
      continue;
    }
  }
  return limited
    ? { ok: false, reason: "limit", message: GEMINI_LIMIT_MESSAGE }
    : { ok: false, reason: "failed", message: "Gemini didn't answer. Try again in a minute." };
}

/**
 * A picture from our own storage, fetched to be read.
 *
 * Only our bucket: a URL from the request is never fetched from anywhere
 * else, or this would be a way to make the server download anything.
 */
export async function ownImage(url: string): Promise<{ mime: string; data: Buffer } | null> {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  if (!base || !url.startsWith(`${base}/storage/v1/object/public/images/`)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const mime = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0];
    if (!mime.startsWith("image/")) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return data.length > 6_000_000 ? null : { mime, data };
  } catch {
    return null;
  }
}
