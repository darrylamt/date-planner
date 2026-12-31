import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  answerPlan,
  changePerson,
  fetchRoom,
  fetchRoomBrief,
  changeRoom,
  messagesAfter,
  messagesBefore,
  newId,
  say,
  setPin,
  takeBack,
  votePoll,
  type Answer,
  type MessageMeta,
  type Person,
  type Pin,
  type RoomDetails,
  type RoomMessage,
  type RoomPage,
} from "./rooms";
import { noteSeen } from "./groupList";

/*
 * One group's conversation, held once and drawn by every screen that shows
 * it: the chat, its details, a plan opened from it.
 *
 * Messages arrive live from the database (Supabase Realtime, room_messages is
 * the only table that is published) and everything is written through the
 * server. Live is an improvement and never the only way: whatever is missed
 * while the line was down is read again, and a phone that cannot get a live
 * line at all asks every few seconds instead.
 */

/** Said on this phone and not yet saved. */
export interface Outgoing {
  client_id: string;
  body: string;
  reply_to: number | null;
  at: string;
  /** Why it did not go; null while it is on its way. */
  failed: { reason: string; message: string } | null;
}

export interface RoomState {
  /** "gone": this person is not in it, or it is no more. "signed_out": nobody is. "failed": nothing could be read. */
  status: "loading" | "ready" | "gone" | "signed_out" | "failed";
  why: string | null;
  details: RoomDetails | null;
  /** Oldest first. */
  messages: RoomMessage[];
  /** There are older ones to fetch, from before `from`. */
  more: boolean;
  from: number | null;
  loadingMore: boolean;
  outbox: Outgoing[];
  /** Everybody whose name has been heard, whether or not they are still here. */
  known: Record<string, Person>;
}

interface Room {
  id: string;
  state: RoomState;
  listeners: Set<() => void>;
  /** Screens showing it. */
  watchers: number;
  channel: RealtimeChannel | null;
  /** Raised with each new line, so a late word from an old one is ignored. */
  line: number;
  live: boolean;
  /** The line dropped since the last full read, so old messages may have changed too. */
  missed: boolean;
  /** When each message last changed here, by an event or by this phone: a slower read must not undo it. */
  touched: Map<number, number>;
  dropped: Set<number>;
  /** When a message came in while the group was open, for the ones that rise in. */
  arrived: Map<number, number>;
  readTo: number;
  readTimer: ReturnType<typeof setTimeout> | null;
  briefTimer: ReturnType<typeof setTimeout> | null;
  beat: ReturnType<typeof setInterval> | null;
  beats: number;
  sending: Promise<unknown>;
  /** The first read, which anything else waits for. */
  opening: Promise<void> | null;
  /** An older page on its way. */
  older: Promise<void> | null;
  /** Which tap each vote is on, so an answer to an earlier one is ignored. */
  votes: Map<number, number>;
  all: () => Promise<void>;
  after: () => Promise<void>;
  brief: () => Promise<void>;
  subscribe: (heard: () => void) => () => void;
  read: () => RoomState;
}

const EMPTY: RoomState = { status: "loading", why: null, details: null, messages: [], more: false, from: null, loadingMore: false, outbox: [], known: {} };
const rooms = new Map<string, Room>();

/** Runs one at a time; asked again meanwhile, it runs once more after. */
function oneAtATime(run: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  const go = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = run()
      .catch(() => undefined)
      .finally(() => {
        running = null;
        if (again) {
          again = false;
          void go();
        }
      });
    return running;
  };
  return go;
}

function roomOf(id: string): Room {
  const held = rooms.get(id);
  if (held) return held;
  const room = {
    id,
    state: EMPTY,
    listeners: new Set<() => void>(),
    watchers: 0,
    channel: null,
    line: 0,
    live: false,
    missed: false,
    touched: new Map<number, number>(),
    dropped: new Set<number>(),
    arrived: new Map<number, number>(),
    readTo: 0,
    readTimer: null,
    briefTimer: null,
    beat: null,
    beats: 0,
    sending: Promise.resolve(),
    opening: null,
    older: null,
    votes: new Map<number, number>(),
  } as unknown as Room;
  room.all = oneAtATime(() => readAll(room));
  room.after = oneAtATime(() => readAfter(room));
  room.brief = oneAtATime(() => readBrief(room));
  room.subscribe = (heard) => {
    room.listeners.add(heard);
    return () => room.listeners.delete(heard);
  };
  room.read = () => room.state;
  rooms.set(id, room);
  return room;
}

function set(room: Room, change: Partial<RoomState>) {
  room.state = { ...room.state, ...change };
  room.listeners.forEach((heard) => heard());
}

// Another account's groups are not this one's, even for a moment.
supabase.auth.onAuthStateChange((event) => {
  if (event !== "SIGNED_OUT") return;
  for (const room of rooms.values()) {
    hangUp(room);
    set(room, { ...EMPTY, status: "signed_out" });
  }
  rooms.clear();
});

/* ── putting messages in ──────────────────────────────────────────────── */

const newestIn = (messages: RoomMessage[]) => messages[messages.length - 1]?.id ?? 0;

/** New or changed messages, into their places. `now`: they came in while somebody was looking. */
function put(room: Room, incoming: RoomMessage[], { fresh = false }: { fresh?: boolean } = {}) {
  const rows = incoming.filter((m) => !room.dropped.has(m.id));
  if (!rows.length) return;
  const now = Date.now();
  const held = new Map(room.state.messages.map((m) => [m.id, m]));
  // Sent from here: it is on the screen already, so it does not rise in a second time.
  const sent = new Set(room.state.outbox.map((o) => o.client_id));
  let asked = 0;
  for (const m of rows) {
    if (!held.has(m.id)) {
      if (fresh && !(m.client_id && sent.has(m.client_id))) room.arrived.set(m.id, now);
      if (fresh && m.status === "pending") asked += 1;
    }
    room.touched.set(m.id, now);
    held.set(m.id, m);
  }
  const messages = [...held.values()].sort((a, b) => a.id - b.id);
  const landed = new Set(rows.map((m) => m.client_id).filter(Boolean));
  const { details } = room.state;
  set(room, {
    messages,
    from: room.state.from ?? messages[0]?.id ?? null,
    ...(landed.size ? { outbox: room.state.outbox.filter((o) => !landed.has(o.client_id)) } : {}),
    ...(asked && details ? { details: { ...details, questions: { ...details.questions, asked: Math.min(details.questions.allowance, details.questions.asked + asked) } } } : {}),
  });
  // A new face: their name comes with the group's details.
  if (rows.some((m) => m.user_id && !room.state.known[m.user_id])) briefSoon(room);
}

/** Change one that is already here. */
function patch(room: Room, id: number, change: (m: RoomMessage) => RoomMessage) {
  room.touched.set(id, Date.now());
  set(room, { messages: room.state.messages.map((m) => (m.id === id ? change(m) : m)) });
}

function drop(room: Room, id: number) {
  room.dropped.add(id);
  const { messages, details } = room.state;
  if (messages.some((m) => m.id === id)) set(room, { messages: messages.filter((m) => m.id !== id) });
  // A pin comes off with the note that says so, and with the message it is on.
  if (details?.pins?.some((p) => p.id === id || p.message.id === id)) putPins(room, details.pins);
}

/** What is pinned now, less anything that has gone since it was read. */
function putPins(room: Room, pins: Pin[] | undefined) {
  if (room.state.details) set(room, { details: { ...room.state.details, pins: pins?.filter((p) => !room.dropped.has(p.id) && !room.dropped.has(p.message.id)) } });
}

const byId = (people: Person[]) => Object.fromEntries(people.map((p) => [p.id, { id: p.id, name: p.name, photo: p.photo }]));

/** A read of the newest page, asked for at `since`: true for everything in its range, except what has changed here meanwhile. */
function takePage(room: Room, page: RoomPage, since: number): Pick<RoomState, "messages" | "more" | "from"> {
  const { messages: held, more, from } = room.state;
  const changedSince = (id: number) => (room.touched.get(id) ?? 0) >= since;
  const here = new Map(held.map((m) => [m.id, m]));
  const read = page.messages.filter((m) => !room.dropped.has(m.id)).map((m) => (changedSince(m.id) ? (here.get(m.id) ?? m) : m));
  const newest = newestIn(page.messages);
  const later = held.filter((m) => m.id > newest && changedSince(m.id));
  const start = page.from ?? 0;
  // What was held from before still joins up only when the two overlap; otherwise more was said than one page holds.
  const joins = page.more && held.some((m) => m.id >= start);
  const older = joins ? held.filter((m) => m.id < start) : [];
  return { messages: [...older, ...read, ...later], more: older.length ? more : page.more, from: older.length ? from : page.from };
}

/* ── reading ──────────────────────────────────────────────────────────── */

function refused(room: Room, r: { status: number; reason?: string; message: string }) {
  if (r.reason === "not_in_room") {
    hangUp(room);
    set(room, { ...EMPTY, status: "gone", why: r.message });
  } else if (!room.state.details) set(room, { status: r.reason === "sign_in" ? "signed_out" : "failed", why: r.message });
}

async function readAll(room: Room) {
  const since = Date.now();
  if (room.state.status === "failed" || room.state.status === "signed_out") set(room, { status: "loading", why: null });
  const r = await fetchRoom(room.id);
  if (!r.ok) return refused(room, r);
  room.missed = false;
  const { messages: _m, more: _more, from: _from, ...details } = r;
  room.readTo = Math.max(room.readTo, r.me.read);
  set(room, { status: "ready", why: null, details, ...takePage(room, r, since), known: { ...room.state.known, ...byId([...r.left, ...r.people]) } });
  if (r.pins?.length) putPins(room, r.pins);
}

async function readBrief(room: Room) {
  const r = await fetchRoomBrief(room.id);
  if (!r.ok) return refused(room, r);
  set(room, { details: r, known: { ...room.state.known, ...byId([...r.left, ...r.people]) } });
  if (r.pins?.length) putPins(room, r.pins);
}

/** What was said since the newest message held. */
async function readAfter(room: Room) {
  if (!room.state.details) await room.opening;
  if (!room.state.details) return;
  const r = await messagesAfter(room.id, newestIn(room.state.messages));
  if (!r.ok) return refused(room, r);
  if (r.more) return void room.all();
  if (!r.messages.length) return;
  set(room, { known: { ...room.state.known, ...byId(r.people) } });
  put(room, r.messages, { fresh: true });
  if (r.messages.some((m) => m.kind === "system")) briefSoon(room);
}

/** Notes reach every phone in the group at once, so each asks a moment later, and not all together. */
function briefSoon(room: Room) {
  if (room.briefTimer) return;
  room.briefTimer = setTimeout(
    () => {
      room.briefTimer = null;
      if (room.watchers) void room.brief();
    },
    300 + Math.random() * 900
  );
}

async function readOlder(room: Room, far: boolean) {
  const { more, from } = room.state;
  if (!more || !from) return;
  set(room, { loadingMore: true });
  const r = await messagesBefore(room.id, from, far);
  // Read afresh meanwhile, from somewhere else: this page would leave a hole.
  if (!r.ok || room.state.from !== from) return set(room, { loadingMore: false });
  const held = new Set(room.state.messages.map((m) => m.id));
  set(room, {
    loadingMore: false,
    messages: [...r.messages.filter((m) => !held.has(m.id) && !room.dropped.has(m.id)), ...room.state.messages],
    more: r.more,
    from: r.from ?? from,
    known: { ...room.state.known, ...byId(r.people) },
  });
}

/** The page before what is held. Asked for while one is on its way, it is that one. */
function older(room: Room, far = false): Promise<void> {
  room.older ??= readOlder(room, far)
    .catch(() => undefined)
    .finally(() => {
      room.older = null;
    });
  return room.older;
}
export const loadOlder = (id: string) => older(roomOf(id));

/** Read back as far as one message, so it can be gone to. What to say when it cannot be; null when it is there. */
export async function reachBack(id: string, message: number): Promise<string | null> {
  const room = roomOf(id);
  for (let page = 0; page < 25; page++) {
    const { messages, more, from } = room.state;
    if (messages.some((m) => m.id === message)) return null;
    if (!more || !from || from <= message) return "That message isn't here any more.";
    await older(room, true);
    if (room.state.from === from) return "That didn't load. Try again.";
  }
  return "That's too far back to go to.";
}

/* ── the live line ────────────────────────────────────────────────────── */

function pickUp(room: Room) {
  if (room.channel || !room.watchers || room.state.status === "gone") return;
  const line = ++room.line;
  const current = () => room.line === line;
  const table = { schema: "public", table: "room_messages" };
  const here = { ...table, filter: `room_id=eq.${room.id}` };
  // Its own name each time: a line being put down is still known by the old one.
  const channel = supabase.channel(`group:${room.id}:${line}`, { config: { postgres_changes_options: { wait: true } } });
  room.channel = channel;

  const whole = (m: Partial<RoomMessage>): m is RoomMessage => typeof m.id === "number" && typeof m.body === "string" && typeof m.meta === "object" && m.meta !== null;
  channel
    .on("postgres_changes", { event: "INSERT", ...here }, ({ new: row }) => {
      if (!current()) return;
      const m = row as Partial<RoomMessage>;
      // A message too long to be sent whole is fetched instead.
      if (!whole(m)) return void room.after();
      // Already here means it was read, or sent, first: what is held is at least as new.
      if (room.state.messages.some((x) => x.id === m.id)) return;
      put(room, [m], { fresh: true });
      if (m.kind === "system") briefSoon(room);
    })
    .on("postgres_changes", { event: "UPDATE", ...here }, ({ new: row }) => {
      if (!current()) return;
      const m = row as Partial<RoomMessage>;
      if (typeof m.id !== "number") return;
      const held = room.state.messages.find((x) => x.id === m.id);
      // Only what changed may be in it, so it is laid over what is held.
      if (held) put(room, [{ ...held, ...m, body: m.body ?? held.body, meta: m.meta ?? held.meta } as RoomMessage]);
      // Pinned from further back than is held: it may have been taken away.
      else if (room.state.details?.pins?.some((p) => p.message.id === m.id)) briefSoon(room);
      else if (m.id > newestIn(room.state.messages)) void room.after();
    })
    // Not filtered, because a deletion says only which one: any that are not held here are nothing to do with this group.
    .on("postgres_changes", { event: "DELETE", ...table }, ({ old }) => {
      const id = (old as { id?: unknown }).id;
      if (current() && typeof id === "number") drop(room, id);
    })
    .on("system", {}, (p: { extension?: string; status?: string }) => {
      if (current() && p.extension === "postgres_changes" && p.status === "ok") void room.after();
    });

  // The line is only this person's once the socket has their sign-in.
  void supabase.realtime
    .setAuth()
    .catch(() => undefined)
    .then(() => {
      if (!current()) return;
      channel.subscribe((status) => {
        if (!current()) return;
        const live = status === "SUBSCRIBED";
        if (live) void (room.missed ? room.all() : room.after());
        else room.missed = true;
        room.live = live;
      });
    });
}

function putDown(room: Room) {
  const { channel } = room;
  room.line += 1;
  room.channel = null;
  room.live = false;
  if (channel) void supabase.removeChannel(channel).catch(() => undefined);
}

function hangUp(room: Room) {
  putDown(room);
  for (const t of [room.readTimer, room.briefTimer]) if (t) clearTimeout(t);
  if (room.beat) clearInterval(room.beat);
  room.readTimer = room.briefTimer = room.beat = null;
}

/** Without a live line: ask, more often while Duro is answering, and now and then for everything. */
function beat(room: Room) {
  if (room.live || AppState.currentState !== "active" || room.state.status !== "ready") return;
  room.beats += 1;
  const waiting = room.state.messages.some((m) => waitingFor(m));
  if (waiting || room.beats % 15 === 0) void room.all();
  else if (room.beats % 3 === 0) void room.after();
}

const BEAT_MS = 4000;
/** How long an answer may take before it is taken for lost. */
const ANSWER_MS = 3 * 60_000;
export const waitingFor = (m: RoomMessage) => m.status === "pending" && Date.now() - Date.parse(m.created_at) < ANSWER_MS;

// Behind other apps the phone stops the line itself, a while later and without a word; so it is put down and picked up again.
AppState.addEventListener("change", (state) => {
  for (const room of rooms.values()) {
    if (!room.watchers) continue;
    if (state === "background") {
      putDown(room);
      room.missed = true;
    } else if (state === "active" && !room.channel) {
      pickUp(room);
      void room.all();
    }
  }
});

function watch(room: Room): () => void {
  room.watchers += 1;
  if (room.watchers === 1) {
    // Out of it before, and asked for again: they may have been let back in.
    if (room.state.status === "gone" || room.state.status === "signed_out") set(room, EMPTY);
    room.opening = room.all();
    pickUp(room);
    room.beat ??= setInterval(() => beat(room), BEAT_MS);
  }
  let watching = true;
  return () => {
    if (!watching) return;
    watching = false;
    room.watchers -= 1;
    // A moment's grace: going from one of its screens to another is not leaving.
    setTimeout(() => {
      if (!room.watchers) hangUp(room);
    }, 1500);
  };
}

/** A group, kept up to date for as long as the screen is open. */
export function useRoom(id: string): RoomState {
  const room = roomOf(id);
  useEffect(() => watch(room), [room]);
  return useSyncExternalStore(room.subscribe, room.read, room.read);
}

export const rereadRoom = (id: string) => roomOf(id).all();
/** Signed in since it was last tried: read it, on a line that has their sign-in. */
export function reopenRoom(id: string) {
  const room = roomOf(id);
  putDown(room);
  pickUp(room);
  void room.all();
}
export const rereadDetails = (id: string) => roomOf(id).brief();

/** True for a moment after a message comes in, so it rises into place and older ones do not. */
export const justArrived = (id: string, message: number) => Date.now() - (roomOf(id).arrived.get(message) ?? 0) < 1200;

/* ── reading marks ────────────────────────────────────────────────────── */

/** The chat is in front of somebody: everything in it is read. */
export function markRead(id: string, { now = false }: { now?: boolean } = {}) {
  const room = roomOf(id);
  const newest = room.state.messages[room.state.messages.length - 1];
  if (!newest) return;
  noteSeen(id, newest.created_at);
  const post = () => {
    room.readTimer = null;
    const to = newestIn(room.state.messages);
    if (to <= room.readTo) return;
    room.readTo = to;
    void changeRoom(id, { action: "read", up_to: to });
  };
  if (now) {
    if (room.readTimer) clearTimeout(room.readTimer);
    post();
  } else room.readTimer ??= setTimeout(post, 1200);
}

/* ── saying and doing ─────────────────────────────────────────────────── */

async function deliver(room: Room, out: Outgoing): Promise<void> {
  const r = await say(room.id, { client_id: out.client_id, body: out.body, reply_to: out.reply_to });
  if (r.ok) {
    // In one step with the message arriving, so there is never a frame with neither.
    put(room, r.pending ? [r.message, r.pending] : [r.message], { fresh: true });
    if (room.state.outbox.some((o) => o.client_id === out.client_id)) set(room, { outbox: room.state.outbox.filter((o) => o.client_id !== out.client_id) });
    // Without a live line, any note this set off ("all the questions are used") is fetched.
    if (!room.live) void room.after();
    return;
  }
  set(room, { outbox: room.state.outbox.map((o) => (o.client_id === out.client_id ? { ...o, failed: { reason: r.reason ?? "", message: r.message } } : o)) });
  if (r.reason === "unpaid" || r.reason === "archived" || r.reason === "not_in_room") void room.brief();
}

/** Shown at once, and sent in the order it was said. */
export function sendMessage(id: string, body: string, replyTo: number | null = null) {
  const room = roomOf(id);
  const out: Outgoing = { client_id: newId(), body, reply_to: replyTo, at: new Date().toISOString(), failed: null };
  set(room, { outbox: [...room.state.outbox, out] });
  room.sending = room.sending.then(() => deliver(room, out)).catch(() => undefined);
}

export function sendAgain(id: string, clientId: string) {
  const room = roomOf(id);
  const out = room.state.outbox.find((o) => o.client_id === clientId);
  if (!out?.failed) return;
  set(room, { outbox: room.state.outbox.map((o) => (o === out ? { ...o, failed: null } : o)) });
  room.sending = room.sending.then(() => deliver(room, out)).catch(() => undefined);
}

export function forgetUnsent(id: string, clientId: string) {
  const room = roomOf(id);
  set(room, { outbox: room.state.outbox.filter((o) => o.client_id !== clientId) });
}

/** A message the server handed back: a poll just started, a plan just shared. */
export function addMessage(id: string, message: RoomMessage | null) {
  if (message) put(roomOf(id), [message], { fresh: true });
}

const withVote = (votes: string[][] | undefined, me: string, options: number[], of: number): string[][] =>
  Array.from({ length: of }, (_, i) => {
    const others = (votes?.[i] ?? []).filter((v) => v !== me);
    return options.includes(i) ? [...others, me] : others;
  });

/** Vote in a poll or answer a plan. Shown at once; put back if it did not save. */
export async function vote(id: string, message: RoomMessage, options: number[]): Promise<Answer<object>> {
  const room = roomOf(id);
  const me = room.state.details?.me.id;
  if (!me) return { ok: false, status: 0, message: "Try again in a moment." };
  const turn = (room.votes.get(message.id) ?? 0) + 1;
  room.votes.set(message.id, turn);
  const of = message.kind === "poll" ? (message.meta.options?.length ?? 0) : 3;
  patch(room, message.id, (m) => ({ ...m, meta: { ...m.meta, votes: withVote(m.meta.votes, me, options, of) } }));
  const r = message.kind === "poll" ? await votePoll(id, message.id, options) : await answerPlan(id, message.id, options[0] ?? null);
  // Tapped again since: the last tap is the one that counts.
  if (room.votes.get(message.id) !== turn) return r;
  if (r.ok) {
    if (r.message) put(room, [r.message]);
  } else {
    patch(room, message.id, (m) => ({ ...m, meta: { ...m.meta, votes: message.meta.votes } }));
    void room.all();
  }
  return r;
}

/** Keep a message at the top of the chat for everybody, or stop. Shown at once; put back if it did not save. */
export async function pinMessage(id: string, message: RoomMessage, on: boolean): Promise<Answer<{ pins: Pin[] }>> {
  const room = roomOf(id);
  const before = room.state.details?.pins ?? [];
  const others = before.filter((p) => p.message.id !== message.id);
  // Its note is not written yet, so it has no number.
  putPins(room, on ? [{ id: 0, message }, ...others] : others);
  const r = await setPin(id, message.id, on);
  if (!r.ok) {
    putPins(room, before);
    return r;
  }
  // The notes of whatever came off go too, where nothing live will say so.
  for (const p of before) if (!r.pins.some((now) => now.id === p.id)) drop(room, p.id);
  putPins(room, r.pins);
  if (!room.live) void room.after();
  return r;
}

export async function removeMessage(id: string, message: number): Promise<Answer<object>> {
  const r = await takeBack(id, message);
  if (r.ok) {
    patch(roomOf(id), message, (m) => ({ ...m, status: "removed", body: "", meta: {} }));
    void roomOf(id).brief();
  }
  return r;
}

/** Hidden here straight away, once enough people have reported it. */
export const holdMessage = (id: string, message: number) => patch(roomOf(id), message, (m) => ({ ...m, status: "held" }));

export async function blockPerson(id: string, person: string, on: boolean): Promise<Answer<object>> {
  const room = roomOf(id);
  const r = await changePerson(id, on ? "block" : "unblock", person);
  if (!r.ok) return r;
  // Blocked: what they said goes now. Unblocked: it comes back, so everything is read afresh.
  set(room, on ? { messages: room.state.messages.filter((m) => m.user_id !== person) } : { messages: [], from: null, more: false });
  await room.all();
  return r;
}

/** What a message says, in a line, for quoting it. */
export function inBrief(m: RoomMessage): string {
  const meta: MessageMeta = m.meta ?? {};
  if (m.status === "removed") return "A message that was taken away";
  if (m.status === "held") return "A message being checked";
  if (m.kind === "poll") return `Poll: ${meta.question ?? ""}`;
  if (m.kind === "plan" && meta.plan) return `Plan: ${meta.plan.title}`;
  const said = m.body.replace(/[*_]{1,2}/g, "").replace(/\s+/g, " ").trim();
  return said || meta.cards?.[0]?.title || "A message";
}
