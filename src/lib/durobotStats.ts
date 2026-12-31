import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/fetchAll";
import { fold } from "@/lib/fold";

/*
 * Durobot usage for Admin -> Durobot (owner, 6 Dec 2026): who uses it, what
 * they ask, what it reaches for, and what it could not find. Read from what
 * the chat already stores (conversations, messages, chat_misses); nothing new
 * is recorded for this. Only the pieces shown are asked for: a month of
 * whole messages is 223 KB, and every question ever asked is 46 (27 Dec 2026).
 */

/** What Durobot did, in words. */
const TOOL: Record<string, string> = {
  search_venues: "Searched places",
  search_events: "Searched events",
  search_menu_items: "Searched dishes",
  get_venue: "Opened a place",
  build_plan: "Built a plan",
  estimate_budget: "Estimated a budget",
  ghana_guide: "Read the Ghana guide",
  search_films: "Searched films",
  check_opening_hours: "Checked opening hours",
  list_past_outings: "Looked at past plans",
  request_reservation: "Asked for a table",
};
export const toolName = (id: string) => TOOL[id] ?? id.replace(/_/g, " ");

/** One chat, by what the person said in it. */
export interface Chat {
  id: string;
  /** In the order they said it. */
  said: string[];
  /** When they last did. */
  at: string;
  who: string;
}

/** Something people asked for that Duro doesn't hold, however many times. */
export interface Miss {
  kind: "place" | "area" | "dish" | "event";
  query: string;
  areas: string[];
  n: number;
  last: string;
}

type Row = { id: string; conversation_id: string; created_at: string; text: string | null; conversations: { user_id: string | null } | null };
type Person = { id: string; email: string | null; display_name: string | null };

/** Somebody without an account still has a profile: one with no email on it. */
const GUEST = "Guest";
/** Their name, or else their email: on a list one of them is enough. */
const short = (p: Person | null | undefined) => p?.display_name?.trim() || p?.email || GUEST;

/** Everything the page shows for the time since `since`, and three counts for the time before it. */
export async function durobotStats(db: SupabaseClient, since: string | null, before: string | null) {
  /** A question is a person's message that opens with words. The app also sends what a search found as theirs. */
  const asked = (columns: string, from: string | null, to?: string) =>
    fetchAllRows<Row>((a, b) => {
      let q = db.from("messages").select(columns).eq("role", "user").eq("content->0->>type", "text").order("created_at", { ascending: false }).order("id");
      if (from) q = q.gte("created_at", from);
      if (to) q = q.lt("created_at", to);
      return q.range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>;
    });
  const inTime = <Q extends { gte: (column: string, value: string) => Q }>(q: Q) => (since ? q.gte("created_at", since) : q);

  const [rows, old, replies, missed] = await Promise.all([
    asked("id, conversation_id, created_at, text:content->0->>text, conversations(user_id)", since),
    since && before ? asked("id, conversation_id, conversations(user_id)", before, since) : null,
    // What a reply reached for. Six pieces is more than any has had: four was the most by 27 Dec 2026.
    fetchAllRows<Record<string, string | null>>((a, b) =>
      inTime(db.from("messages").select("a:content->0->>name, b:content->1->>name, c:content->2->>name, d:content->3->>name, e:content->4->>name, f:content->5->>name").eq("role", "assistant"))
        .order("created_at", { ascending: false })
        .order("id")
        .range(a, b) as unknown as PromiseLike<{ data: Record<string, string | null>[] | null; error: unknown }>
    ),
    fetchAllRows<{ created_at: string; kind: Miss["kind"]; query: string; area: string | null }>((a, b) =>
      inTime(db.from("chat_misses").select("created_at, kind, query, area")).order("created_at", { ascending: false }).order("id").range(a, b)
    ),
  ]);

  // Who asked, as the admin knows them.
  const user = (r: Row) => r.conversations?.user_id ?? `guest ${r.conversation_id}`;
  const ids = [...new Set(rows.map((r) => r.conversations?.user_id).filter((id): id is string => Boolean(id)))];
  const lots = Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, (i + 1) * 150));
  const people = new Map((await Promise.all(lots.map(async (some) => ((await db.from("profiles").select("id, email, display_name").in("id", some)).data ?? []) as Person[]))).flat().map((p) => [p.id, p]));

  const counts = (list: Row[]) => ({ questions: list.length, chats: new Set(list.map((r) => r.conversation_id)).size, people: new Set(list.map(user)).size });

  // Newest first, and so are the chats, by their last question. Guests are counted together: one can't be told from the next.
  const chats = new Map<string, Chat>();
  const byPerson = new Map<string, { id: string; label: string; n: number }>();
  for (const r of rows) {
    const who = short(people.get(r.conversations?.user_id ?? ""));
    const chat = chats.get(r.conversation_id) ?? { id: r.conversation_id, said: [], at: r.created_at, who };
    const words = (r.text ?? "").trim().slice(0, 300);
    if (words) chat.said.unshift(words);
    chats.set(chat.id, chat);
    const id = who === GUEST ? GUEST : user(r);
    const had = byPerson.get(id) ?? { id, label: who === GUEST ? "Guests" : who, n: 0 };
    had.n++;
    byPerson.set(id, had);
  }

  const tools = new Map<string, number>();
  for (const r of replies) for (const name of Object.values(r)) if (name) tools.set(name, (tools.get(name) ?? 0) + 1);

  // The newest comes first, so the first of each is when it was last asked for.
  const misses = new Map<string, Miss>();
  for (const m of missed) {
    const key = `${m.kind}:${fold(m.query.trim())}`;
    const had = misses.get(key) ?? { kind: m.kind, query: m.query.trim(), areas: [], n: 0, last: m.created_at };
    had.n++;
    if (m.area && !had.areas.includes(m.area)) had.areas.push(m.area);
    misses.set(key, had);
  }

  return {
    now: counts(rows),
    was: old ? counts(old) : null,
    chats: [...chats.values()].filter((c) => c.said.length),
    misses: [...misses.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)),
    days: rows.map((r) => r.created_at.slice(0, 10)),
    tools: [...tools].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, label: toolName(id), n })),
    people: [...byPerson.values()].sort((a, b) => b.n - a.n).slice(0, 10),
  };
}

type Block = { type?: string; text?: string; name?: string; list?: { open?: boolean; counts?: { events: number; activities: number } } };
/** What the app listed under a reply (chat/eventList.ts), since the reply itself no longer says. */
const listed = (b: Block) => {
  if (b?.type !== "cards" || !b.list?.open || !b.list.counts) return [];
  const { events, activities } = b.list.counts;
  return [`Listed ${[events ? `${events} ${events === 1 ? "event" : "events"}` : "", activities ? `${activities} ${activities === 1 ? "thing" : "things"} to do` : ""].filter(Boolean).join(" and ")}`];
};
type Message = { role: string; content: Block[] | string | null; created_at: string };

/** One conversation, in order, for reading it through. */
export async function durobotConversation(db: SupabaseClient, id: string) {
  const [{ data: conv }, messages] = await Promise.all([
    db.from("conversations").select("user_id, title").eq("id", id).maybeSingle(),
    fetchAllRows<Message>((a, b) => db.from("messages").select("role, content, created_at, seq").eq("conversation_id", id).order("created_at").order("seq").range(a, b)),
  ]);
  if (!conv) return null;
  const c = conv as { user_id: string | null; title: string | null };
  const { data: p } = c.user_id ? await db.from("profiles").select("id, email, display_name").eq("id", c.user_id).maybeSingle() : { data: null };
  const person = p as Person | null;

  const words = (content: Message["content"]) =>
    typeof content === "string"
      ? content.trim()
      : (content ?? [])
          .filter((b) => b?.type === "text" && b.text)
          .map((b) => b.text!.trim())
          .join("\n")
          .trim();
  /** What one person said, or everything Durobot did and said before they spoke again. */
  const turns: { them: boolean; text: string; tools: string[]; at: string }[] = [];
  for (const m of messages) {
    const text = words(m.content);
    if (m.role === "user") {
      if (text) turns.push({ them: true, text, tools: [], at: m.created_at });
      continue;
    }
    const used = Array.isArray(m.content) ? m.content.flatMap((b) => (b?.type === "tool_use" && b.name ? [toolName(b.name)] : listed(b))) : [];
    const last = turns[turns.length - 1];
    if (last && !last.them) {
      last.text = [last.text, text].filter(Boolean).join("\n");
      last.tools = [...new Set([...last.tools, ...used])];
    } else if (text || used.length) turns.push({ them: false, text, tools: [...new Set(used)], at: m.created_at });
  }
  return { title: c.title, who: [person?.display_name, person?.email].filter(Boolean).join(", ") || GUEST, turns };
}
