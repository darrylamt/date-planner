import { supabase } from "./supabase";
import { nativeOptional } from "./nativeOptional";
import type { ChatCard, ChatList, Itinerary, PlanInputs } from "./types";

/*
 * Group chats (owner, 26 Dec 2026): the shapes and the requests. The rules
 * are the server's (src/lib/rooms.ts and /api/rooms); nothing is decided
 * here. One person pays for a group, the rest join free, and every refusal
 * comes back in words that can be shown as they are.
 *
 * The live conversation is roomLive.ts, the list of groups groupList.ts.
 */
const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const TIMEOUT_MS = 20_000;

export const MESSAGE_MAX = 2000;
/** "@duro" or "@Durobot" in a message asks Duro. The server's rule (roomDuro.ts), so the app knows before sending. */
export const ASKS_DURO = /(?:^|[^\w@.])@duro(?:bot)?\b/i;

export type Role = "owner" | "admin" | "member";
export type Lifespan = "permanent" | "temporary";

export interface Person {
  id: string;
  name: string;
  photo: string | null;
}
export interface Member extends Person {
  role: Role;
}

/** A plan as its card in the chat needs it. */
export interface PlanBrief {
  id: string;
  title: string;
  date: string;
  start: string;
  people: number;
  total: number;
  stops: { name: string; at: string }[];
  image: string | null;
}

export interface MessageMeta {
  cards?: ChatCard[];
  /** Everything on for the days somebody asked Duro about. */
  list?: ChatList;
  /** What Duro is doing while an answer is on its way. */
  doing?: string;
  /** The answer did not come. */
  failed?: boolean;
  question?: string;
  options?: string[];
  multiple?: boolean;
  closed?: boolean;
  /** Who chose what: one list of people per option. A plan's are in, maybe, can't. */
  votes?: string[][];
  plan?: PlanBrief;
  /** The group has settled on this plan. */
  chosen?: boolean;
  /** What a note is about ("joined", "renamed"). */
  event?: string;
  /** The message a note is about: "Kofi pinned a message". */
  message?: number;
}

export interface RoomMessage {
  id: number;
  room_id: string;
  user_id: string | null;
  kind: "text" | "duro" | "poll" | "plan" | "system";
  body: string;
  meta: MessageMeta;
  reply_to: number | null;
  status: "visible" | "pending" | "held" | "removed";
  client_id: string | null;
  created_at: string;
}

/** Duro's own: an answer, or a plan it made. Nothing else is without a person, because an account that goes takes its words with it. */
export const byDuro = (m: Pick<RoomMessage, "kind" | "user_id">) => m.kind === "duro" || (m.kind === "plan" && !m.user_id);

export interface GroupPlan {
  active: boolean;
  until: string | null;
  granted: boolean;
  covers: number;
  covering: number;
  asked: number;
  allowance: number;
}

export interface ListedRoom {
  id: string;
  name: string;
  lifespan: Lifespan;
  event_date: string | null;
  archived: boolean;
  /** When something was last said. */
  at: string;
  role: Role;
  muted: boolean;
  paid: boolean;
  /** This person is the one paying for it. */
  pays: boolean;
  people: number;
  unread: number;
  last: string;
}

export interface SharedPlan {
  message_id: number;
  user_id: string | null;
  chosen: boolean;
  plan: PlanBrief;
  votes: string[][];
}

export interface Pin {
  /** The note that says so. Taking the pin off takes the note away. */
  id: number;
  message: RoomMessage;
}

export interface RoomDetails {
  room: { id: string; name: string; lifespan: Lifespan; event_date: string | null; archived: boolean; paid: boolean; link: string | null; size: number };
  me: { id: string; role: Role; muted: boolean; read: number; pays: boolean };
  questions: { asked: number; allowance: number };
  people: Member[];
  /** Wrote something here and has since left, so their words keep a name. */
  left: Person[];
  blocked: string[];
  plans: SharedPlan[];
  /** What is kept at the top of the chat, newest first. */
  pins?: Pin[];
}

/** The messages that come with it; left out of a brief read. */
export interface RoomPage {
  messages: RoomMessage[];
  more: boolean;
  /** Where the page starts, whether or not its first message was one they may see. */
  from: number | null;
}

/** A refusal: `message` can be shown as it is, `reason` is for the app to act on. */
export interface Refused {
  ok: false;
  status: number;
  message: string;
  reason?: string;
}
export type Answer<T> = ({ ok: true } & T) | Refused;

const OFFLINE: Refused = { ok: false, status: 0, reason: "offline", message: "We couldn't reach Duro!. Check your connection and try again." };

/** `anyone`: may be asked without an account, as an invitation is. */
async function ask<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown, { anyone = false }: { anyone?: boolean } = {}): Promise<Answer<T>> {
  if (!BASE) return OFFLINE;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token && !anyone) return { ok: false, status: 401, reason: "sign_in", message: "Sign in to use groups." };
    const res = await fetch(`${BASE}/api/rooms${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const said = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && said?.ok === true) return said as { ok: true } & T;
    return {
      ok: false,
      status: res.status,
      message: typeof said?.message === "string" ? said.message : "That didn't work. Try again in a moment.",
      ...(typeof said?.reason === "string" ? { reason: said.reason } : {}),
    };
  } catch {
    return OFFLINE;
  } finally {
    clearTimeout(timer);
  }
}

/* ── the groups somebody is in ────────────────────────────────────────── */

/** Without an account the answer is only whether groups are open, so Home can show there is something to sign in for. */
export const fetchGroups = () => ask<{ open: boolean; plan: GroupPlan | null; rooms: ListedRoom[] }>("GET", "", undefined, { anyone: true });

export const startGroup = (g: { name: string; lifespan: Lifespan; event_date?: string | null }) => ask<{ id: string }>("POST", "", g);

export interface Invitation {
  /** `mark`: what its colour is worked out from, the same as inside. */
  group: { name: string; mark?: string; lifespan: Lifespan; event_date: string | null; people: number };
  /** In it already. */
  room: string | null;
  needsName: boolean;
  blocked: "archived" | "unpaid" | "full" | null;
}
/** What a link leads to. Whoever holds it may see that before they sign in, or the link is a locked door with no sign on it. */
export const fetchInvitation = (code: string) => ask<Invitation>("GET", `/join?code=${encodeURIComponent(code)}`, undefined, { anyone: true });
export const joinGroup = (code: string, name?: string) => ask<{ id: string; joined: boolean }>("POST", "/join", { code, ...(name ? { name } : {}) });

/* ── one group ────────────────────────────────────────────────────────── */

export const fetchRoom = (id: string) => ask<RoomDetails & RoomPage>("GET", `/${id}`);
export const fetchRoomBrief = (id: string) => ask<RoomDetails>("GET", `/${id}?brief=1`);

export type RoomAction =
  | { action: "rename"; name: string }
  | { action: "when"; event_date: string | null }
  | { action: "keep" | "new_link" | "archive" | "unarchive" | "leave" | "pay" }
  | { action: "read"; up_to: number }
  | { action: "mute"; on: boolean };
export const changeRoom = (id: string, change: RoomAction) => ask<{ link?: string }>("POST", `/${id}`, change);

/** `far`: a bigger page, on the way back to one message. */
export const messagesBefore = (id: string, before: number, far = false) => ask<RoomPage & { people: Person[] }>("GET", `/${id}/messages?before=${before}${far ? "&far=1" : ""}`);
export const messagesAfter = (id: string, after: number) => ask<RoomPage & { people: Person[] }>("GET", `/${id}/messages?after=${after}`);

export interface Saying {
  client_id: string;
  body: string;
  reply_to?: number | null;
  /** At most one of these: a place, an event or a film, sent as its card. */
  venue_id?: string;
  event_id?: string;
  film_slug?: string;
}
export const say = (id: string, message: Saying) => ask<{ message: RoomMessage; pending: RoomMessage | null }>("POST", `/${id}/messages`, message);
export const takeBack = (id: string, message: number) => ask<object>("DELETE", `/${id}/messages?message=${message}`);

/** Keep a message at the top of the chat for everybody, or stop. */
export const setPin = (id: string, message: number, on: boolean) => ask<{ pins: Pin[] }>("POST", `/${id}/pins`, { message_id: message, on });

export const startPoll = (id: string, poll: { client_id: string; question: string; options: string[]; multiple: boolean }) =>
  ask<{ message: RoomMessage }>("POST", `/${id}/polls`, { action: "create", ...poll });
export const votePoll = (id: string, message: number, options: number[]) => ask<{ message: RoomMessage | null }>("POST", `/${id}/polls`, { action: "vote", message_id: message, options });
export const closePoll = (id: string, message: number) => ask<{ message: RoomMessage | null }>("POST", `/${id}/polls`, { action: "close", message_id: message });

export interface FullPlan {
  id: string;
  title: string;
  inputs: PlanInputs;
  itinerary: Itinerary;
  chosen: boolean;
}
export const fetchSharedPlan = (id: string, plan: string) => ask<{ plan: FullPlan }>("GET", `/${id}/plans?plan=${plan}`);
export const sharePlan = (id: string, slug: string, client_id: string) => ask<{ message: RoomMessage }>("POST", `/${id}/plans`, { action: "share", client_id, slug });
/** 0 in, 1 maybe, 2 can't; null takes it back. */
export const answerPlan = (id: string, message: number, option: number | null) =>
  ask<{ message: RoomMessage }>("POST", `/${id}/plans`, { action: "answer", message_id: message, option });
export const settleOn = (id: string, plan: string, on: boolean) => ask<{ message: RoomMessage | null }>("POST", `/${id}/plans`, { action: "choose", plan_id: plan, on });

export const changePerson = (id: string, action: "remove" | "admin" | "member" | "owner" | "block" | "unblock", user_id: string) =>
  ask<{ link?: string }>("POST", `/${id}/people`, { action, user_id });
export const reportMessage = (id: string, message: number, reason: string) =>
  ask<{ hidden: boolean; message: string }>("POST", `/${id}/people`, { action: "report", message_id: message, reason });

/* ── small things every group screen needs ────────────────────────────── */

const Crypto = nativeOptional<typeof import("expo-crypto")>(() => require("expo-crypto"));

/** An id for something about to be sent, so sending it twice over a bad line lands it once. */
export function newId(): string {
  try {
    if (Crypto) return Crypto.randomUUID();
  } catch {
    // Falls through: it only has to be different from the last one.
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (x) => {
    const r = Math.floor(Math.random() * 16);
    return (x === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Someone";
export const runsIt = (role: Role | undefined) => role === "owner" || role === "admin";
export const peopleCount = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** "Sat 3 Jan", as the group's screens write a day. */
export function dayWords(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** Today, by the phone. */
export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** What to say when inviting somebody. The link is added by shareLink. */
export const inviteText = (name: string) => `Join ${name} on Duro! Chat, vote and plan it together. It's free to join.`;
