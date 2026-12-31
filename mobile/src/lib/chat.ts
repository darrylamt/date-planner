import { supabase } from "./supabase";
import type { ChatCard, ChatList, Itinerary, PlanInputs } from "./types";
import { nativeOptional } from "./nativeOptional";

/**
 * Expo's streaming fetch, if this binary has it.
 *
 * Required defensively rather than imported, because JavaScript ships over the
 * air and native code does not: a build already on a phone receives this
 * bundle without ever having compiled the module behind expo/fetch, and an
 * Expo module throws at import when its native half is missing, taking the
 * whole screen down rather than the one feature that wanted it.
 *
 * Falling back to the global fetch costs the progress and not the answer. Its
 * Response exposes no body reader in React Native, so the reader check below
 * misses, the events are read in one go, and the reply still arrives, just
 * without "Searching menus" appearing on the way.
 */
const streamingFetch = nativeOptional(
  () => (require("expo/fetch") as typeof import("expo/fetch")).fetch
);

/**
 * The chat stream, read a chunk at a time.
 *
 * React Native's built-in fetch cannot stream a response body: awaiting it
 * resolves only once the whole thing has arrived, which for a turn that calls
 * three tools is ten seconds of a screen showing nothing. Expo ships a fetch
 * that does support it, and that is the only reason this import is not the
 * global one. If it ever regresses, the fallback is to drop the reader and
 * await res.text(), which still works: the events are newline-delimited and
 * parsing them in one go loses the progress, not the answer.
 *
 * The endpoint lives on the web app because it holds the model key. Same
 * arrangement as /api/generate, and for the same reason.
 */
const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

/** What Durobot writes at the end of a reply that needs the phone's location: drawn as a button, never shown. */
export const SHARE_LOCATION = "[[share_location]]";

export type ChatEvent =
  | { type: "conversation"; id: string; remaining: number; tier: "free" | "pro" }
  | { type: "tool"; name: string; label: string }
  /** A real itinerary, sent beside the prose so the card is never retyped. */
  | { type: "plan"; itinerary: Itinerary; inputs: PlanInputs }
  /** The places, events and films the reply named, as cards under it, and everything on for the days asked about. */
  | { type: "cards"; cards: ChatCard[]; list?: ChatList }
  | { type: "text"; text: string }
  /** Which stored messages the question and its answer became. */
  | { type: "done"; asked?: string; answered?: string }
  | { type: "error"; message: string };

/** Thrown so the screen can show a paywall rather than an error. */
export class OutOfMessagesError extends Error {
  constructor(
    readonly tier: "free" | "pro",
    readonly used: number,
    readonly allowance: number
  ) {
    super("out_of_messages");
    this.name = "OutOfMessagesError";
  }
}

export class SignInRequiredError extends Error {
  constructor() {
    super("sign_in_required");
    this.name = "SignInRequiredError";
  }
}

export async function* streamChat(opts: {
  message: string;
  conversationId?: string;
  signal?: AbortSignal;
  /** The season the app is dressed for (its dates or the preview), so Durobot can be too. */
  season?: "christmas" | null;
  /** Where the phone is, only right after its owner tapped "Share my location". Not stored, here or on the server. */
  near?: { lat: number; lng: number };
}): AsyncGenerator<ChatEvent> {
  if (!BASE) throw new Error("EXPO_PUBLIC_API_URL is unset, so chat cannot reach the server.");

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new SignInRequiredError();

  const doFetch = (streamingFetch ?? globalThis.fetch) as typeof globalThis.fetch;

  // The phone's id, so plans built here lean on what this phone kept before sign-in too.
  const deviceId = await import("./deviceId").then((m) => m.getDeviceId()).catch(() => null);

  const res = await doFetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...(deviceId ? { "x-duro-device": deviceId } : {}),
    },
    body: JSON.stringify({
      // 3: this build draws a list of what is on (EventsList). 2 was guide facts as cards.
      cards: 3,
      // This build draws a "Share my location" button where a reply asks for one (SHARE_LOCATION).
      asks_location: 1,
      message: opts.message,
      ...(opts.near ? { near: opts.near } : {}),
      ...(opts.conversationId ? { conversation_id: opts.conversationId } : {}),
      ...(opts.season ? { season: opts.season } : {}),
    }),
    signal: opts.signal,
  });

  if (res.status === 401) throw new SignInRequiredError();
  if (res.status === 402) {
    const body = (await res.json()) as { tier: "free" | "pro"; used: number; allowance: number };
    throw new OutOfMessagesError(body.tier, body.used, body.allowance);
  }
  if (!res.ok) throw new Error(`chat failed: ${res.status}`);

  const reader = (res.body as ReadableStream<Uint8Array> | null | undefined)?.getReader?.();
  if (!reader) {
    // No streaming available. Read it whole and replay the events in order, so
    // the conversation still works and only the progress is lost.
    const text = await res.text();
    for (const event of parseEvents(text).events) yield event;
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    // A chunk can split an event in half, so only whole ones are consumed and
    // the remainder stays in the buffer for the next read.
    const { events, rest } = parseEvents(buffer);
    buffer = rest;
    for (const event of events) yield event;
  }
}

/** Server-sent events are separated by a blank line and prefixed "data: ". */
function parseEvents(buffer: string): { events: ChatEvent[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const events: ChatEvent[] = [];

  for (const part of parts) {
    const line = part.trim();
    if (!line.startsWith("data:")) continue;
    try {
      events.push(JSON.parse(line.slice(5).trim()) as ChatEvent);
    } catch {
      // A malformed frame is dropped rather than ending the stream: losing one
      // progress line is better than losing the answer behind it.
    }
  }

  return { events, rest };
}

export interface StoredMessage {
  id: string;
  role: "user" | "assistant";
  content: { type: string; text?: string; cards?: ChatCard[]; list?: ChatList; pinned?: string }[];
  created_at: string;
}

/**
 * Past turns, read straight from Supabase.
 *
 * RLS scopes these to the signed-in user, so no endpoint is needed, the same
 * arrangement the catalogue and saved plans already use. Tool calls and their
 * results are stored alongside the prose and filtered out here: they are what
 * the model needed, not what the person said.
 */
export async function fetchConversation(conversationId: string): Promise<
  { id: string; role: "user" | "assistant"; text: string; at: string; cards?: ChatCard[]; list?: ChatList; pinned: string | null }[]
> {
  // A question and its answer are stored at the same moment, so only seq says which came first (0051).
  const inOrder = (column: "seq" | "created_at") => supabase.from("messages").select("id, role, content, created_at").eq("conversation_id", conversationId).order(column, { ascending: true });
  let { data, error } = await inOrder("seq");
  if (error) ({ data } = await inOrder("created_at"));

  return ((data ?? []) as StoredMessage[])
    .map((m) => ({
      id: m.id,
      role: m.role,
      at: m.created_at,
      text: (m.content ?? [])
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join(""),
      // The cards that went with the reply, kept on it by the server (chat/cards.ts).
      cards: (m.content ?? []).flatMap((b) => (b.type === "cards" && Array.isArray(b.cards) ? b.cards : [])),
      list: (m.content ?? []).find((b) => b.type === "cards" && b.list)?.list,
      pinned: (m.content ?? []).find((b) => b.pinned)?.pinned ?? null,
    }))
    .filter((m) => m.text.trim().length > 0);
}

/** Keep one of their messages at the top of the chat, or stop. What to say when it did not save; null when it did. */
export async function pinChatMessage(id: string, on: boolean): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch(`${BASE}/api/chat/pins`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ message: id, on }),
    });
    if (res.ok) return null;
    const said = (await res.json().catch(() => null)) as { message?: string } | null;
    return said?.message ?? "That didn't save. Try again.";
  } catch {
    return "We couldn't reach Duro!. Check your connection and try again.";
  }
}

/** The most recent thread, so the tab reopens where it was left. */
export async function fetchLatestConversation(): Promise<string | null> {
  const { data } = await supabase
    .from("conversations")
    .select("id")
    .eq("archived", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data as { id: string } | null)?.id ?? null;
}

/** How many messages are left, for the composer's footer. */
export async function fetchAllowance(): Promise<{
  tier: "free" | "pro";
  remaining: number;
  allowance: number;
} | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  /*
   * The month everybody is in. UTC is the local calendar in Accra, so this is
   * the same string the server's date_trunc produces and there is no question
   * of whose midnight resets the count.
   */
  const period = new Date();
  period.setUTCDate(1);
  const periodStart = period.toISOString().slice(0, 10);

  const [{ data }, { data: usage }] = await Promise.all([
    supabase.from("entitlements").select("tier, status, expires_at").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("chat_usage")
      .select("messages_used")
      .eq("user_id", user.id)
      .eq("period_start", periodStart)
      .maybeSingle(),
  ]);

  const row = data as { tier: "free" | "pro"; status: string | null; expires_at: string | null } | null;
  const used = Number((usage as { messages_used?: number } | null)?.messages_used ?? 0);

  /*
   * No entitlements row means free, not unused.
   *
   * This used to return a full allowance whenever that row was absent, on the
   * reasoning that somebody with no row had never chatted. The row it was
   * reasoning about is chat_usage; the row it was testing is entitlements,
   * and those are unrelated -- only 2 of 23 accounts have ever had an
   * entitlements row, so almost every free user was shown "5 messages left"
   * however many they had spent, until the server refused the next one.
   *
   * Cosmetic rather than exploitable: consume_chat_message on the server is
   * what actually gates, and it counts properly. But a footer that says five
   * and a send that says none is the app calling the server a liar.
   */
  /*
   * Pro only while it runs: a free week (0119) or a lapsed subscription has
   * an end date, as the server's own check reads it (entitlements.ts isPro).
   */
  const running =
    row?.tier === "pro" &&
    (row.status === "active" || row.status === "in_grace") &&
    (!row.expires_at || Date.parse(row.expires_at) > Date.now());
  const tier = running ? "pro" : "free";

  /*
   * Pro is shown as unlimited rather than as a number. The fair-use cap is
   * real and the server enforces it, but counting down from 150 in front of
   * somebody who has paid turns a generous limit into a meter they watch.
   */
  if (tier === "pro") return { tier: "pro", remaining: Infinity, allowance: Infinity };

  return {
    tier: "free",
    remaining: Math.max(0, FREE_MONTHLY - used),
    allowance: FREE_MONTHLY,
  };
}

/**
 * Mirrors FREE_MONTHLY_MESSAGES on the server, and is only ever used to draw
 * the footer. The server decides what may actually be spent; if these two ever
 * disagree, the server is right and this is cosmetic.
 */
const FREE_MONTHLY = 5;
