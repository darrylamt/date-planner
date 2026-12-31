import { randomBytes, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCaller } from "./supabase/server";
import { sendExpoPush, tokensForUsers, type PushMessage } from "./pushServer";
import { SITE_URL } from "./site";
import type { Itinerary, PlanInputs } from "./types";

/*
 * Group chats (0123, owner 26 Dec 2026): what every route under /api/rooms
 * shares.
 *
 * One person pays and the rest join free, so "is this paid for" is asked of
 * the group, never of whoever is typing. A group nobody pays for is not
 * taken away: it can be read, and it waits. Every write comes through here
 * with the service role, after the caller is shown to be in the room; the
 * phones only ever read messages for themselves, live.
 */

/** Groups one plan covers at a time. Archived ones do not count. */
export const ROOMS_PER_PLAN = 3;
/** The database holds the same ceiling (rooms.max_members). */
export const ROOM_PEOPLE = 12;
/**
 * Questions to @Duro a month, across every group one plan covers.
 *
 * A hundred while Durobot runs on Sonnet 5, where a question asked cold costs
 * up to 4 cents (measured 26 Dec 2026): 4 dollars at the very most, which is
 * what a small subscription can carry. On Haiku 5.5 the same question costs a
 * fifth of a cent, and this could be 300 for less money.
 */
export const ROOM_QUESTIONS = 100;
/** Reports from this many different people hide a message until the team looks. */
export const REPORTS_TO_HIDE = 2;
export const MESSAGE_MAX = 2000;
/** Messages sent to a phone at a time. */
export const PAGE = 50;
/** Messages a group keeps at the top of its chat. One more takes the oldest one's place. */
export const PINS = 5;
/**
 * The group plan's entitlement in RevenueCat, spelled the same in the app
 * (mobile/src/lib/purchases.ts). It is not Pro's: the webhook keeps the two
 * apart by this name, so paying for a group never unlocks Pro, nor Pro a group.
 */
export const GROUP_ENTITLEMENT = "duro_group";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ROOM_CODE = /^[A-Za-z0-9_-]{16}$/;

export type Role = "owner" | "admin" | "member";

export interface RoomRow {
  id: string;
  kind: "group" | "direct";
  lifespan: "permanent" | "temporary";
  name: string | null;
  code: string | null;
  payer_id: string | null;
  event_date: string | null;
  archived_at: string | null;
  max_members: number;
  created_at: string;
}

/** As a phone hears of one live: the columns members are granted, and no others. */
export interface MessageRow {
  id: number;
  room_id: string;
  user_id: string | null;
  kind: "text" | "duro" | "poll" | "plan" | "system";
  body: string;
  meta: Record<string, unknown>;
  reply_to: number | null;
  status: "visible" | "pending" | "held" | "removed";
  client_id: string | null;
  created_at: string;
}
export const MESSAGE_COLUMNS = "id, room_id, user_id, kind, body, meta, reply_to, status, client_id, created_at";
const ROOM_COLUMNS = "id, kind, lifespan, name, code, payer_id, event_date, archived_at, max_members, created_at";

/* ── answering ────────────────────────────────────────────────────────── */

/** A refusal in words the app can show as they are; `reason` is for the app to act on. */
export function no(status: number, message: string, reason?: string) {
  return NextResponse.json({ ok: false, message, ...(reason ? { reason } : {}) }, { status });
}
export const yes = (body: Record<string, unknown> = {}) => NextResponse.json({ ok: true, ...body });

/** The caller's account, or null. Not somebody without one: a group is people who know who they are talking to. */
export async function accountOf(req: Request): Promise<string | null> {
  const caller = await getCaller(req).catch(() => null);
  return caller && !caller.anonymous ? caller.id : null;
}
export const signInFirst = () => no(401, "Sign in to use groups.", "sign_in");
export const notInRoom = () => no(404, "You are not in that group.", "not_in_room");

/* ── who is in the room ───────────────────────────────────────────────── */

export interface Seat {
  room: RoomRow;
  role: Role;
  muted: boolean;
  lastRead: number;
}

/** This person's place in this room; null when they have none, whatever the reason. */
export async function seatIn(db: SupabaseClient, roomId: string, userId: string): Promise<Seat | null> {
  if (!UUID.test(roomId)) return null;
  const { data } = await db.from("room_members").select(`role, muted, last_read_id, rooms(${ROOM_COLUMNS})`).eq("room_id", roomId).eq("user_id", userId).maybeSingle();
  const row = data as unknown as { role: Role; muted: boolean; last_read_id: number; rooms: RoomRow | null } | null;
  return row?.rooms ? { room: row.rooms, role: row.role, muted: row.muted, lastRead: Number(row.last_read_id) } : null;
}

export const runsIt = (role: Role) => role === "owner" || role === "admin";

/** Why nobody can write in it just now, as an answer to send; null when they can. */
export async function closed(db: SupabaseClient, room: RoomRow): Promise<NextResponse | null> {
  if (room.archived_at) return no(409, "This group is archived. Whoever runs it can bring it back.", "archived");
  const { data } = await db.rpc("room_is_paid", { p_room: room.id });
  return data ? null : no(402, "This group needs its group plan before anyone can write in it.", "unpaid");
}

export interface Person {
  id: string;
  name: string;
  photo: string | null;
}

/** Names as people set them, never an email address. */
export async function peopleOf(db: SupabaseClient, ids: string[]): Promise<Map<string, Person>> {
  const out = new Map<string, Person>();
  const wanted = [...new Set(ids)].filter(Boolean);
  if (!wanted.length) return out;
  const { data } = await db.from("profiles").select("id, display_name, avatar_url").in("id", wanted);
  for (const p of (data ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]) {
    out.set(p.id, { id: p.id, name: p.display_name?.trim() || "Someone", photo: p.avatar_url });
  }
  return out;
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Someone";

/** Whom this person has blocked: their messages are left out of everything sent to them. */
export async function blockedBy(db: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data } = await db.from("user_blocks").select("blocked_id").eq("blocker_id", userId);
  return new Set(((data ?? []) as { blocked_id: string }[]).map((b) => b.blocked_id));
}

/* ── the group plan ───────────────────────────────────────────────────── */

export interface GroupPlan {
  active: boolean;
  /** When it renews or ends; null for one given by hand. */
  until: string | null;
  /** Given by hand rather than bought. */
  granted: boolean;
  covers: number;
  covering: number;
  asked: number;
  allowance: number;
}

export function planRuns(row: { status: string; expires_at: string | null } | null | undefined): boolean {
  return Boolean(row && (row.status === "active" || row.status === "in_grace") && (!row.expires_at || Date.parse(row.expires_at) > Date.now()));
}

/** First of the month, UTC, as the database counts it (consume_room_question). */
const thisMonth = () => `${new Date().toISOString().slice(0, 7)}-01`;

export async function questionsAsked(db: SupabaseClient, payerId: string | null): Promise<number> {
  if (!payerId) return 0;
  const { data } = await db.from("room_questions").select("asked").eq("payer_id", payerId).eq("period_start", thisMonth()).maybeSingle();
  return Number((data as { asked: number } | null)?.asked ?? 0);
}

export async function groupPlanOf(db: SupabaseClient, userId: string): Promise<GroupPlan> {
  const [{ data: sub }, { data: covering }, asked] = await Promise.all([
    db.from("group_subscriptions").select("status, source, expires_at").eq("user_id", userId).maybeSingle(),
    db.rpc("rooms_covered", { p_user: userId }),
    questionsAsked(db, userId),
  ]);
  const row = sub as { status: string; source: string | null; expires_at: string | null } | null;
  return {
    active: planRuns(row),
    until: row?.expires_at ?? null,
    granted: row?.source === "grant",
    covers: ROOMS_PER_PLAN,
    covering: Number(covering ?? 0),
    asked,
    allowance: ROOM_QUESTIONS,
  };
}

/**
 * Whether groups are open to everybody yet.
 *
 * Until ROOMS_LIVE is 1, the app shows them only to somebody who already has
 * a group plan or is already in a group: the owner, and whoever the owner
 * invites. Opening them to everyone waits for the group plan to be on sale,
 * and for Apple to have seen it.
 */
export const roomsLive = () => process.env.ROOMS_LIVE === "1";

/* ── the way in ───────────────────────────────────────────────────────── */

/** Sixteen URL-safe characters from twelve random bytes: the only thing between a stranger and a group. */
export const newRoomCode = () => randomBytes(12).toString("base64url");
export const roomLink = (code: string) => `${SITE_URL}/g/${code}`;

/* ── saying things ────────────────────────────────────────────────────── */

/**
 * The group's own notes: "Kofi joined Lapaz Crew", "Ama named the group Lapaz Crew".
 * They are also how every phone hears that something other than a message has
 * changed, so `event` says what, and the app reads the group again.
 *
 * `who` is everybody it names. A note is nobody's message, so deleting an
 * account would leave their name behind in it: forgetIn() finds it by this.
 * `about` is the message it is about. True once it is there.
 */
export async function note(db: SupabaseClient, roomId: string, body: string, event: string, who: string[] = [], about?: number): Promise<boolean> {
  const { error } = await db
    .from("room_messages")
    .insert({ room_id: roomId, kind: "system", body: body.slice(0, 300), meta: { event, ...(who.length ? { who } : {}), ...(about ? { message: about } : {}) } });
  if (error) console.error("could not leave a note in a group", event, error.message);
  return !error;
}

export interface Pin {
  /** The note that says so: "Kofi pinned a message". */
  id: number;
  message: MessageRow;
}

/**
 * What a group has pinned, newest first (owner, 31 Dec 2026).
 *
 * A pin is the note it leaves in the chat, pointing at the message it is
 * about, and taking the pin off takes the note away. So nothing is written on
 * the message, where votes are being counted (room_tally), and every phone
 * hears of both the way it hears of anything said. A message that is taken
 * away or hidden stops being pinned with it.
 */
export async function pinsOf(db: SupabaseClient, roomId: string): Promise<Pin[]> {
  const { data } = await db.from("room_messages").select("id, meta").eq("room_id", roomId).eq("kind", "system").eq("meta->>event", "pinned").order("id", { ascending: false }).limit(50);
  const notes = ((data ?? []) as { id: number; meta: { message?: number } }[]).filter((n) => Number.isSafeInteger(n.meta.message));
  if (!notes.length) return [];
  const { data: rows } = await db.from("room_messages").select(MESSAGE_COLUMNS).eq("room_id", roomId).eq("status", "visible").in("id", notes.map((n) => n.meta.message!));
  const messages = new Map(((rows ?? []) as unknown as MessageRow[]).map((m) => [m.id, m]));
  const pins: Pin[] = [];
  for (const n of notes) {
    const message = messages.get(n.meta.message!);
    // Pinned by two people at the same moment, it is there once.
    if (message && !pins.some((p) => p.message.id === message.id)) pins.push({ id: n.id, message });
  }
  return pins.slice(0, PINS);
}

/** The group by its name, for a line about it: "Kofi joined Lapaz Crew" (owner, 28 Dec 2026). */
export const calledRoom = (room: { name: string | null } | null | undefined) => room?.name?.trim() || "the group";

/**
 * Everybody's phone but the author's, those who muted the group, and those
 * who blocked the author. `only`: just whoever runs it. `title` in place of
 * the group's name, where the news names the group itself.
 */
export async function tellRoom(db: SupabaseClient, room: { id: string; name: string | null }, from: string | null, body: string, only?: "owner", title?: string): Promise<void> {
  const { data } = await db.from("room_members").select("user_id, role").eq("room_id", room.id).eq("muted", false);
  let ids = ((data ?? []) as { user_id: string; role: Role }[]).filter((m) => !only || m.role === only).map((m) => m.user_id).filter((id) => id !== from);
  if (!ids.length) return;
  if (from) {
    const { data: blocks } = await db.from("user_blocks").select("blocker_id").eq("blocked_id", from).in("blocker_id", ids);
    const hiding = new Set(((blocks ?? []) as { blocker_id: string }[]).map((b) => b.blocker_id));
    ids = ids.filter((id) => !hiding.has(id));
  }
  const tokens = await tokensForUsers(db, ids);
  const text = body.replace(/[*_]{1,2}/g, "").replace(/\s+/g, " ").trim();
  const messages: PushMessage[] = [...tokens.values()].flat().map((to) => ({
    to,
    title: title ?? room.name ?? "Duro!",
    body: text.length > 178 ? `${text.slice(0, 175)}…` : text,
    sound: "default",
    data: { url: `/group/${room.id}`, room: room.id },
  }));
  if (messages.length) await sendExpoPush(messages);
}

/**
 * For deleting an account (/api/account/delete): call it before, and what it
 * returns after the account is gone.
 *
 * The database does the leaving (room_member_gone): their messages and votes
 * go, and somebody else runs the group. This tells the phones that are left,
 * and takes away the notes that would still say their name.
 */
export async function leavingGroups(db: SupabaseClient, userId: string): Promise<() => Promise<void>> {
  const { data } = await db.from("room_members").select("room_id, rooms(payer_id)").eq("user_id", userId);
  const seats = (data ?? []) as unknown as { room_id: string; rooms: { payer_id: string | null } | null }[];
  return async () => {
    await db.from("room_messages").delete().eq("kind", "system").contains("meta", { who: [userId] });
    for (const { room_id, rooms } of seats) {
      const { data: left } = await db.from("rooms").select("id").eq("id", room_id).maybeSingle();
      if (!left) continue;
      await note(db, room_id, "Somebody left", "left");
      if (rooms?.payer_id === userId) await note(db, room_id, PLAN_STOPPED, "unpaid");
    }
  };
}

export const PLAN_STOPPED = "The group plan has stopped, so this group can only be read until somebody in it starts one.";

/** The groups one person pays for have started or stopped being paid for: said in each, without saying whose plan it is. */
export async function tellCovered(db: SupabaseClient, payerId: string, running: boolean): Promise<void> {
  const { data } = await db.from("rooms").select("id").eq("payer_id", payerId).eq("kind", "group").is("archived_at", null);
  for (const { id } of (data ?? []) as { id: string }[]) {
    if (running) await note(db, id, "The group plan is running again, so everybody can write.", "paid");
    else await note(db, id, PLAN_STOPPED, "unpaid");
  }
}

/* ── a plan, copied for a group ───────────────────────────────────────── */

/*
 * Named one by one, so what somebody told us about the person they first
 * made it for cannot arrive in a group by being forgotten: not their name or
 * tastes, not who else was coming, not where the phone was ("near me"), and
 * not a field added next year. What is left opens and edits like any plan.
 */
const SHARED_INPUTS = [
  "areaIds", "areaNames", "surpriseMe", "partySize", "budget", "driving", "date", "startTime", "hours", "stops", "vibes", "focus", "focuses",
  "cuisine", "cuisines", "formality", "alcohol", "occasion", "city", "radiusKm", "movie", "movieGenres", "eventNight", "crew", "estimates", "visitor",
] as const satisfies readonly (keyof PlanInputs)[];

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

export function planForGroup(inputs: PlanInputs, itinerary: Itinerary): { inputs: PlanInputs; itinerary: Itinerary; brief: PlanBrief } | null {
  if (!inputs || !Array.isArray(itinerary?.stops) || !itinerary.stops.length || !/^\d{4}-\d{2}-\d{2}$/.test(inputs.date ?? "")) return null;
  const kept = Object.fromEntries(SHARED_INPUTS.filter((k) => inputs[k] !== undefined).map((k) => [k, inputs[k]]));
  const plan: Itinerary = {
    ...itinerary,
    title: String(itinerary.title ?? "").trim().slice(0, 120) || "An outing",
    personal_summary: "",
    stops: itinerary.stops.slice(0, 8).map((s) => ({
      ...s,
      why_this_fits: "",
      orders: (s.orders ?? []).map(({ why: _why, ...order }) => order),
    })),
  };
  // One made plan, whose stops are read together for ranking (0089): a copy is not that person's plan.
  delete plan.plan_key;
  delete plan.group;
  return {
    inputs: {
      ...(kept as unknown as PlanInputs),
      companions: [],
      occasionDetail: {},
      partner: { name: "", gender: "unspecified", food: "", place: "", interests: "", avoid: "" },
    },
    itinerary: plan,
    brief: {
      id: randomUUID(),
      title: plan.title,
      date: inputs.date,
      start: inputs.startTime,
      people: Number(inputs.partySize) || 1,
      total: Math.round(Number(plan.est_total_ghs) || 0),
      stops: plan.stops.map((s) => ({ name: s.name, at: s.arrival_time })),
      image: plan.stops.find((s) => /^https:\/\//.test(s.image_url ?? ""))?.image_url ?? null,
    },
  };
}
