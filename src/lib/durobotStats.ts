import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/fetchAll";

/*
 * Durobot usage for Admin -> Durobot (owner, 6 Dec 2026): who uses it, what
 * they ask, which tools it reaches for, and what it could not find. Read
 * from what the chat already stores (conversations, messages, chat_misses);
 * nothing new is recorded for this.
 */

type Block = { type?: string; text?: string; name?: string };
type MessageRow = { conversation_id: string; role: string; content: Block[] | string | null; created_at: string };

/** The words a person typed, without tool results the app sends back as "user". */
export function userText(content: MessageRow["content"]): string | null {
  if (typeof content === "string") return content.trim() || null;
  const text = (content ?? [])
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text!.trim())
    .join(" ")
    .trim();
  return text || null;
}

export async function durobotStats(db: SupabaseClient, days: number) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const [messages, { data: convs }, { data: misses }] = await Promise.all([
    fetchAllRows<MessageRow>((a, b) =>
      db.from("messages").select("conversation_id, role, content, created_at").gte("created_at", since).order("created_at", { ascending: false }).range(a, b),
    ),
    db.from("conversations").select("id, user_id, title, created_at").range(0, 9999),
    db.from("chat_misses").select("created_at, kind, query, area").gte("created_at", since).order("created_at", { ascending: false }).limit(60),
  ]);

  const convUser = new Map(((convs ?? []) as { id: string; user_id: string | null }[]).map((c) => [c.id, c.user_id]));
  const questions: { at: string; text: string; conversationId: string; userId: string | null }[] = [];
  const tools = new Map<string, number>();
  const perDay = new Map<string, number>();
  const people = new Set<string>();
  const conversations = new Set<string>();

  for (const m of messages) {
    if (m.role === "user") {
      const text = userText(m.content);
      if (!text) continue; // a tool result, not a question
      const uid = convUser.get(m.conversation_id) ?? null;
      questions.push({ at: m.created_at, text, conversationId: m.conversation_id, userId: uid });
      perDay.set(m.created_at.slice(0, 10), (perDay.get(m.created_at.slice(0, 10)) ?? 0) + 1);
      if (uid) people.add(uid);
      conversations.add(m.conversation_id);
    } else if (m.role === "assistant" && Array.isArray(m.content)) {
      for (const b of m.content) if (b?.type === "tool_use" && b.name) tools.set(b.name, (tools.get(b.name) ?? 0) + 1);
    }
  }

  // Who asked, as the admin knows them: name and email.
  const ids = [...people];
  const who = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await db.from("profiles").select("id, email, display_name").in("id", ids.slice(i, i + 150));
    for (const p of (data ?? []) as { id: string; email: string | null; display_name: string | null }[])
      who.set(p.id, [p.display_name, p.email].filter(Boolean).join(", ") || "Signed in, no name");
  }

  // Who asked most, for "who uses it".
  const byPerson = new Map<string, number>();
  for (const q of questions) if (q.userId) byPerson.set(q.userId, (byPerson.get(q.userId) ?? 0) + 1);

  return {
    days,
    questionCount: questions.length,
    conversationCount: conversations.size,
    peopleCount: people.size,
    perDay: [...perDay.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    tools: [...tools.entries()].sort((a, b) => b[1] - a[1]),
    topPeople: [...byPerson.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, n]) => ({ who: who.get(id) ?? "Guest (no account)", n })),
    questions: questions.slice(0, 150).map((q) => ({ ...q, who: q.userId ? (who.get(q.userId) ?? "Guest (no account)") : "Guest (no account)" })),
    misses: (misses ?? []) as { created_at: string; kind: string; query: string; area: string | null }[],
  };
}

/** One conversation, in order, for reading it through. */
export async function durobotConversation(db: SupabaseClient, id: string) {
  const [{ data: conv }, messages] = await Promise.all([
    db.from("conversations").select("id, user_id, title, created_at").eq("id", id).maybeSingle(),
    fetchAllRows<MessageRow & { seq: number | null }>((a, b) =>
      db.from("messages").select("conversation_id, role, content, created_at, seq").eq("conversation_id", id).order("created_at").order("seq").range(a, b),
    ),
  ]);
  if (!conv) return null;
  const c = conv as { id: string; user_id: string | null; title: string | null; created_at: string };
  let who = "Guest (no account)";
  if (c.user_id) {
    const { data: p } = await db.from("profiles").select("email, display_name").eq("id", c.user_id).maybeSingle();
    const pp = p as { email: string | null; display_name: string | null } | null;
    who = [pp?.display_name, pp?.email].filter(Boolean).join(", ") || "Signed in, no name";
  }
  type Turn = { role: "user" | "assistant"; text: string; tools: string[]; at: string };
  const turns = messages.flatMap((m): Turn[] => {
    if (m.role === "user") {
      const text = userText(m.content);
      return text ? [{ role: "user", text, tools: [], at: m.created_at }] : [];
    }
    const blocks = Array.isArray(m.content) ? m.content : [];
    const text = blocks.filter((b) => b?.type === "text" && b.text).map((b) => b.text!).join("\n").trim();
    const used = blocks.filter((b) => b?.type === "tool_use" && b.name).map((b) => b.name!);
    return text || used.length ? [{ role: "assistant", text, tools: used, at: m.created_at }] : [];
  });
  return { title: c.title, who, startedAt: c.created_at, turns };
}
