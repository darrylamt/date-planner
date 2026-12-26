import { z } from "zod";
import { allow, clientIp, rateKey } from "@/lib/rateLimit";
import { recordUsage } from "@/lib/aiUsage";
import { createServiceClient } from "@/lib/supabase/server";
import { consumeMessage, refundMessage } from "@/lib/entitlements";
import { alertOutOfCredit } from "@/lib/outage";
import { buildToolContext, todayInAccra } from "@/lib/chat/tools";
import { getProvider, type ChatTurn, type ModelUsage } from "@/lib/chat/model";
import { unstable_cache } from "next/cache";
import { SYSTEM, buildOpeningContext, CONTEXT_PREFIX } from "@/lib/chat/system";
import { runChat } from "@/lib/chat/run";
import { liveAreas } from "@/lib/coverage";
import { areaCentroids } from "@/lib/areaCentroids";
import { haversineKm } from "@/lib/transport";

/**
 * The chat endpoint.
 *
 * Lives here rather than in the app because it holds the model key, which
 * cannot ship in a binary anyone can unpack. The app calls it the same way it
 * already calls /api/generate.
 *
 * The order of the first three steps is the whole safety story: identify the
 * caller from their own token, spend one message against their allowance, and
 * only then call a model. Charging after the answer would mean a request that
 * fails halfway costs real money and meters nothing, and the failure that
 * matters is the one that keeps failing.
 */
export const maxDuration = 120;

const bodySchema = z.object({
  message: z.string().min(1).max(2000),
  conversation_id: z.string().uuid().optional(),
  /** The app is dressed for a season: its dates, or a preview from Profile. */
  season: z.enum(["halloween", "christmas"]).optional(),
  /** 2: the app draws guide facts as cards (13 Nov 2026). */
  cards: z.number().int().min(1).max(9).optional(),
  /** 1: the app can draw a "Share my location" button for [[share_location]] (19 Dec 2026). */
  asks_location: z.number().int().min(1).max(9).optional(),
  /**
   * Where the phone is, sent only after its owner tapped to share it. Used
   * for this one message to name the nearest areas, then dropped: neither
   * the point nor the areas are written anywhere.
   */
  near: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
});

/** Said at the end of a reply when the app should offer its "Share my location" button. */
const SHARE_LOCATION = "[[share_location]]";

/**
 * Whether a message is about where they are standing. The marker is taken out
 * of a reply to anything else: told to write it only when asked what is near,
 * a model still put it under "good brunch spots in Labone" (26 Dec 2026), and
 * a button asking for somebody's location had better have a reason.
 */
const ABOUT_HERE = /\b(near|nearby|nearest|near me|close|closest|around (me|here)|here|walking|walk|my location|where i am|i'm at|directions|get there)\b/i;

/** Within this of the phone, an area counts as where they are. */
const NEAR_KM = 4;

/** Halloween season, 10 October to 5 November, on Accra's clock (UTC all year). */
function halloweenNow(at = new Date()): boolean {
  const m = at.getUTCMonth() + 1;
  const d = at.getUTCDate();
  return (m === 10 && d >= 10) || (m === 11 && d <= 5);
}

/** The festive season, 1 December to 2 January, on Accra's clock. */
function christmasNow(at = new Date()): boolean {
  const m = at.getUTCMonth() + 1;
  const d = at.getUTCDate();
  return m === 12 || (m === 1 && d <= 2);
}

export async function POST(req: Request) {
  /*
   * Bearer only. The app has no cookie jar, and an unauthenticated chat is an
   * unmetered bill: there would be nobody to charge the message to and nothing
   * stopping one person from sending a million.
   */
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "sign_in_required" }, 401);

  const admin = createServiceClient();
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  const userId = authError ? null : auth.user?.id;
  if (!userId) return json({ error: "sign_in_required" }, 401);

  /*
   * Anonymous accounts can be made by a script, five free messages each
   * (security audit, Oct 2026). A ceiling per network address and one across
   * all of them (0098); past either, the answer is to sign in properly,
   * which the app already knows how to ask for.
   */
  if (auth.user?.is_anonymous) {
    const ip = clientIp(req);
    const ok = (!ip || (await allow(rateKey("chat:anon:ip", ip), 3600, 30))) && (await allow("chat:anon:all", 3600, 300));
    if (!ok) return json({ error: "sign_in_required" }, 401);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  // Before the model, always.
  const spend = await consumeMessage(userId);

  /*
   * A meter that did not answer is not a paywall.
   *
   * Both still refuse, because letting everybody through when the counter
   * breaks is how one bad night becomes the month's bill. But 402 tells the
   * app to sell a subscription, and selling one to somebody who already pays
   * reads as the product losing track of what they bought. 503 says the
   * honest thing, and it is the difference between a bug that is visible in
   * an hour and one that survived a release.
   */
  if (!spend.allowed && spend.reason === "unavailable") {
    return json({ error: "meter_unavailable" }, 503);
  }

  if (!spend.allowed) {
    return json(
      {
        error: "out_of_messages",
        tier: spend.tier,
        used: spend.used,
        allowance: spend.allowance,
      },
      402
    );
  }

  const conversationId = await ensureConversation(admin, userId, body.conversation_id, body.message);
  if (!conversationId) return json({ error: "conversation_not_found" }, 404);

  const history = await loadHistory(admin, conversationId);

  /*
   * The date, the time and the area names ride on the user turn rather than
   * in the system prompt. In the prompt they would change the cached prefix at
   * midnight, for everybody at once; here they cost a few tokens and
   * invalidate nothing.
   *
   * On every turn, not just the first. It used to ride on a conversation's
   * first message only, so a thread reopened two days later still believed it
   * was the day it began, and once history trimming dropped that message the
   * date went with it. It is also no longer saved: the app shows stored
   * messages back to people, and this line, every area name and all, sat at
   * the top of their first bubble.
   */
  const now = new Date();
  const today = todayInAccra();
  // The phone's id too, so what they did before signing in counts towards their taste.
  const ctx = buildToolContext(userId, req.headers.get("x-duro-device"));
  /*
   * Grouped by city, so the assistant can tell Kumasi from a neighbourhood of
   * Accra. Only areas with something a plan can use, as the app lists them:
   * telling the model Duro "covers" two hundred neighbourhoods with nothing in
   * them invites searches that come back empty.
   */
  const areas = await areasForChat().catch(() => []);
  const byCity = new Map<string, string[]>();
  for (const a of areas) {
    const c = a.city || "Accra";
    byCity.set(c, [...(byCity.get(c) ?? []), a.name]);
  }
  const areaNames = [...byCity].map(([c, names]) =>
    byCity.size > 1 ? `${c}: ${names.join(", ")}` : names.join(", ")
  );

  const halloween = body.season === "halloween" || halloweenNow(now);
  // Accra keeps GMT all year, so the UTC clock is the local one.
  const time = now.toISOString().slice(11, 16);
  const christmas = body.season === "christmas" || christmasNow(now);
  /*
   * Where they are, when it matters (owner, 19 Dec 2026). Asked what was
   * near them, Durobot could only say it did not have their location, with
   * nothing to tap. Now a build that can ask is told to ask, with a button,
   * and once they share it the nearest areas are named for this message.
   * Inside the context line, which is never stored (CONTEXT_PREFIX).
   */
  let where = "";
  if (body.near) {
    const centres = await centresForChat().catch(() => []);
    const live = new Set(areas.map((a) => a.id));
    const nearest = centres
      .filter((c) => live.has(c.id) && c.lat != null && c.lng != null)
      .map((c) => ({ name: c.name, km: haversineKm(body.near!, { lat: c.lat!, lng: c.lng! }) }))
      .sort((a, b) => a.km - b.km);
    const close = nearest.filter((n) => n.km <= NEAR_KM).slice(0, 4);
    where = close.length
      ? ` They shared where they are just now: in or near ${close.map((n) => n.name).join(", ")}, nearest first. For "near me", search those areas.`
      : ` They shared where they are just now: none of our areas is within ${NEAR_KM} km${nearest[0] ? `; the nearest is ${nearest[0].name}, about ${Math.round(nearest[0].km)} km away` : ""}. Say so, and offer the nearest.`;
  } else if (body.asks_location) {
    where = ` You do not know where they are. Only if they ask for something near them or near here, ask in one short sentence to share their location, and end that reply with ${SHARE_LOCATION} on its own line: the app turns it into a button. Never write it otherwise.`;
  }
  const opening = buildOpeningContext(today, areaNames, { halloween, christmas, time }).replace(/\]$/, `${where}]`);
  const userContent = `${opening}\n\n${body.message}`;

  const mayAsk = Boolean(body.asks_location) && !body.near && ABOUT_HERE.test(body.message);
  const tidy = (text: string) => (mayAsk ? text : text.split(SHARE_LOCATION).join("").trimEnd());

  const provider = getProvider();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));

      // Sent first so the app can pin a new conversation before any text.
      send({ type: "conversation", id: conversationId, remaining: spend.remaining, tier: spend.tier });

      try {
        for await (const event of runChat({ provider, system: SYSTEM, history, userContent, ctx, factCards: (body.cards ?? 1) >= 2 })) {
          if (event.type === "done") {
            // What the person typed, not the context line it was sent with.
            const [first, ...rest] = event.turns;
            const said: ChatTurn[] =
              first?.role === "user" ? [{ role: "user", content: [{ type: "text", text: body.message }] }, ...rest] : event.turns;
            const turns = said.map((t) => (t.role === "assistant" ? { ...t, content: t.content.map((b) => (b.type === "text" ? { ...b, text: tidy(b.text) } : b)) } : t));
            await persist(admin, conversationId, turns, event.usage);
            send({ type: "done" });
            continue;
          }
          if (event.type === "error") {
            /*
             * The exchange is still written. A conversation missing the turn
             * that failed reads, next time it is opened, as though the person
             * never asked, and the model then answers a follow-up to a
             * question it cannot see.
             */
            send({ type: "error", message: event.message });
            if (event.unanswered) {
              await refundMessage(userId).catch((e) => console.error("could not give the message back", e));
              // The same event the app reads its count from, so the number it shows goes back up too.
              send({ type: "conversation", id: conversationId, remaining: spend.remaining + 1, tier: spend.tier });
            }
            if (event.outOfCredit) await alertOutOfCredit("chat");
            continue;
          }
          send(event.type === "text" ? { ...event, text: tidy(event.text) } : event);
        }
      } catch (e) {
        console.error("chat stream failed", e);
        send({ type: "error", message: "Something went wrong mid-answer. Try again." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Vercel and nginx both buffer by default, which holds every event back
      // until the response ends and turns a stream into a long pause.
      "X-Accel-Buffering": "no",
    },
  });
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** The conversation to append to, creating one on the first message. */
async function ensureConversation(
  admin: ReturnType<typeof createServiceClient>,
  userId: string,
  existing: string | undefined,
  firstMessage: string
): Promise<string | null> {
  if (existing) {
    // Confirmed to be theirs. The id arrives from the client, so without this
    // anyone could append to, and then read back, somebody else's thread.
    const { data } = await admin
      .from("conversations")
      .select("id")
      .eq("id", existing)
      .eq("user_id", userId)
      .maybeSingle();
    if (!data) return null;

    await admin.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", existing);
    return existing;
  }

  const { data, error } = await admin
    .from("conversations")
    .insert({ user_id: userId, title: titleFrom(firstMessage) })
    .select("id")
    .single();

  if (error) {
    console.error("could not open a conversation", error);
    return null;
  }
  return (data as { id: string }).id;
}

/** Enough of the first message to recognise the thread in a list. */
function titleFrom(message: string): string {
  const clean = message.replace(/\s+/g, " ").trim();
  return clean.length <= 60 ? clean : `${clean.slice(0, 57)}…`;
}

async function loadHistory(
  admin: ReturnType<typeof createServiceClient>,
  conversationId: string
): Promise<ChatTurn[]> {
  /*
   * Ordered by seq, not created_at.
   *
   * A whole exchange is written in one insert and every row takes the same
   * now(), so created_at could not separate the assistant turn from the
   * tool_result turn answering it. Tied sort keys come back in whatever order
   * the scan produced, and a shuffled replay is a 400.
   */
  const { data } = await admin
    .from("messages")
    .select("role,content")
    .eq("conversation_id", conversationId)
    .order("seq", { ascending: true });

  return ((data ?? []) as { role: "user" | "assistant"; content: ChatTurn["content"] }[]).map((m) => ({
    role: m.role,
    // Older builds saved the context line into the message; today's arrives fresh.
    // Cards are for the app (cards.ts); the model never sees them.
    content: m.content
      .filter((b) => (b as { type: string }).type !== "cards")
      .map((b) => (b.type === "text" ? { ...b, text: b.text.replace(CONTEXT_PREFIX, "") } : b)),
  }));
}

/** The app's own area list (see /api/areas), held for five minutes rather than rebuilt per message. */
const areasForChat = unstable_cache(() => liveAreas(createServiceClient()), ["chat-live-areas"], { revalidate: 300 });

/** The middle of each area, for naming the nearest to a shared location: an hour, since areas move only when venues do. */
const centresForChat = unstable_cache(() => areaCentroids(createServiceClient()), ["chat-area-centres"], { revalidate: 3600 });

/**
 * Write the exchange.
 *
 * Content blocks in full, not the rendered text. A turn that called a tool is
 * a tool_use block and its matching result, and the next request has to replay
 * both or the model is answering about a call it cannot see. Usage is attached
 * to the assistant turns that incurred it, which is the only way to find out
 * later what a conversation actually cost and whether the prefix cached.
 */
async function persist(
  admin: ReturnType<typeof createServiceClient>,
  conversationId: string,
  turns: ChatTurn[],
  usage: ModelUsage[]
): Promise<void> {
  /*
   * The same numbers, in the two places that each answer a different question.
   *
   * messages.usage keeps them beside the turn they belong to, which is what
   * makes "what did this conversation cost" answerable. ai_usage keeps them
   * beside every other call site, which is what makes "where did the month go"
   * answerable -- and that was the question nobody could answer, because chat
   * was the only caller writing anything down and it wrote somewhere the other
   * callers did not.
   *
   * Not awaited, for the reason every other recordUsage call is not awaited:
   * an answer already streamed to somebody must not fail on a spend log.
   */
  for (const u of usage) {
    void recordUsage("chat", u.model, {
      input_tokens: u.input,
      output_tokens: u.output,
      cache_read_input_tokens: u.cacheRead,
      cache_creation_input_tokens: u.cacheWrite,
    } as never);
  }

  let spent = 0;
  const rows = turns.map((turn) => ({
    conversation_id: conversationId,
    role: turn.role,
    content: turn.content,
    usage: turn.role === "assistant" ? (usage[spent++] ?? null) : null,
  }));

  const { error } = await admin.from("messages").insert(rows);
  if (error) console.error("could not save the exchange", error);
}
