import { CHAT_TOOLS, planFrom, runTool, type ToolContext } from "./tools";
import { buildCards, cardCandidates, factCard, namedIn, usedFacts } from "./cards";
import type { ChatCard } from "../types";
import { isOutOfCredit } from "../outage";
import {
  MAX_TOKENS,
  MAX_TOOL_CALLS_PER_ROUND,
  MAX_TOOL_ROUNDS,
  textOf,
  toolCallsOf,
  trimHistory,
  withoutThinking,
  type ChatBlock,
  type ChatTurn,
  type ModelUsage,
  type Provider,
} from "./model";

/**
 * One user message, answered.
 *
 * A generator rather than a function returning a string, because a turn that
 * calls three tools takes several seconds and a phone showing nothing for
 * several seconds reads as broken. The caller streams these events; the last
 * one carries what must be written to the database.
 *
 * The loop itself is deliberately dull. It calls the model, runs whatever
 * tools it asked for, hands the results back, and stops. Every decision about
 * what is true lives in the tools, and every decision about what to say lives
 * in the system prompt. There is nothing here that could invent a venue.
 */
export type ChatEvent =
  | { type: "tool"; name: string; label: string }
  /*
   * A real itinerary, streamed beside the prose rather than inside it.
   *
   * The alternative is asking the model to read the plan back, which costs a
   * great many output tokens to restate something already assembled, and gets
   * a price wrong sooner or later. The app renders the card from this and the
   * assistant only has to say what it is.
   */
  | { type: "plan"; itinerary: unknown; inputs: unknown }
  /** The places, events and films the reply names, as cards under it (cards.ts). */
  | { type: "cards"; cards: ChatCard[] }
  | { type: "text"; text: string }
  | { type: "done"; turns: ChatTurn[]; usage: ModelUsage[] }
  /**
   * unanswered: the model refused the very first call, so nothing was spent
   * and the message is given back. outOfCredit: and only the owner can fix it.
   */
  | { type: "error"; message: string; unanswered?: boolean; outOfCredit?: boolean };

/** What the app says while a tool runs. Server-side so both clients agree. */
const TOOL_LABEL: Record<string, string> = {
  search_venues: "Looking through the catalogue",
  get_venue: "Reading the details",
  search_menu_items: "Searching menus",
  build_plan: "Building the evening",
  check_opening_hours: "Checking opening hours",
  estimate_budget: "Working out the cost",
  search_events: "Checking what's on",
  list_past_outings: "Looking at your past plans",
  request_reservation: "Logging a table request",
  search_films: "Checking the cinema times",
  ghana_guide: "Checking the guide",
};

export async function* runChat(opts: {
  provider: Provider;
  system: string;
  /** Turns already on this conversation, oldest first. */
  history: ChatTurn[];
  /** What the person just sent, already prefixed with any opening context. */
  userContent: string;
  ctx: ToolContext;
  /** The app draws guide facts as cards (it sent cards: 2). Older apps would show them as films. */
  factCards?: boolean;
}): AsyncGenerator<ChatEvent> {
  const { provider, system, ctx } = opts;

  const userTurn: ChatTurn = {
    role: "user",
    content: [{ type: "text", text: opts.userContent }],
  };

  // What this exchange adds, returned at the end so the caller can persist it.
  const added: ChatTurn[] = [userTurn];
  const usage: ModelUsage[] = [];

  let messages: ChatTurn[] = [...trimHistory(opts.history), userTurn];

  // The one tool that writes something a venue reads. Once per message, so
  // text planted in a venue's description cannot have it lodge request after
  // request in the user's name.
  let reservationLogged = false;
  // Everything this message's tools found that could be a card; the reply decides which are.
  const candidates: ReturnType<typeof cardCandidates> = [];
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let reply;
    try {
      reply = await provider.send({
        system,
        tools: CHAT_TOOLS,
        messages,
        maxTokens: MAX_TOKENS,
      });
    } catch (e) {
      /*
       * Say which kind of failure it was.
       *
       * Every one of these used to read "we could not reach the assistant",
       * which is true of a wrong key, an empty balance, a rate limit and a
       * dropped connection alike, and tells whoever is looking at it nothing
       * at all. The status code is the one thing that separates a problem
       * waiting will fix from a problem only we can.
       */
      const status = (e as { status?: number })?.status;
      const outOfCredit = isOutOfCredit(e);
      console.error(`chat provider failed (${provider.id}/${provider.model}, status ${status})`, e);

      yield {
        type: "error",
        unanswered: round === 0,
        outOfCredit,
        message:
          // A 400 like a bad conversation, and nothing like one: no new chat would help.
          outOfCredit
            ? "I can't answer just now. That's on our side, and we've been told. The rest of the app still works, and this one hasn't been taken from your messages."
            : status === 401 || status === 403
            ? "Our assistant is misconfigured at our end. We are on it."
            : status === 429
              ? "A lot of people are asking at once. Try again in a moment."
              : status === 400
                ? "Something about that conversation confused the assistant. Start a new one and it should be fine."
                : status && status >= 500
                  ? "The assistant is having a moment. Try again shortly."
                  : "We could not reach the assistant just now. Try again in a moment.",
      };
      return;
    }

    usage.push(reply.usage);

    /*
     * A refusal and a truncation both arrive as missing text and need opposite
     * fixes, so they are named separately rather than both becoming "no
     * answer". copy.ts learned this the expensive way: at max_tokens 1500 the
     * thinking ate the whole budget and every plan silently fell back.
     */
    if (reply.stopReason === "refusal") {
      yield { type: "error", message: "I can't help with that one." };
      return;
    }

    const calls = toolCallsOf(reply.blocks);

    /*
     * Words written on the way to a tool call are dropped, from the stream
     * and from the record alike.
     *
     * The prompt asks for no "let me check", and the model writes one anyway
     * on most turns that search. Shown, it arrived glued to the answer
     * ("budget around GHS 800.This Saturday evening...") and said nothing the
     * progress line was not already saying. The answer after the tools is the
     * whole reply; a turn that calls a tool needs only the call.
     */
    const blocks = calls.length ? reply.blocks.filter((b) => b.type !== "text") : reply.blocks;
    // Kept without its thinking; sent back with it, which the next round needs (ChatBlock).
    const assistantTurn: ChatTurn = { role: "assistant", content: withoutThinking(blocks) };
    added.push(assistantTurn);
    messages = [...messages, { role: "assistant", content: blocks }];

    const text = calls.length ? "" : textOf(reply.blocks);
    if (text) yield { type: "text", text };
    /*
     * The places it named, as cards, sent after the words they belong to and
     * kept on the reply (a "cards" block, which history strips before the
     * model reads it back), so they are there when the conversation reopens.
     */
    if (text && candidates.length) {
      const cards = [
        ...(opts.factCards ? usedFacts(text, candidates).map(factCard) : []),
        ...(await buildCards(ctx.catalog, namedIn(text, candidates)).catch(() => [] as ChatCard[])),
      ];
      if (cards.length) {
        yield { type: "cards", cards };
        assistantTurn.content = [...assistantTurn.content, { type: "cards", cards } as unknown as ChatBlock];
      }
    }
    if (!calls.length) {
      if (!text) {
        yield {
          type: "error",
          message:
            reply.stopReason === "max_tokens"
              ? "That answer was cut off before it finished. Ask me again, more narrowly."
              : "I did not manage an answer to that. Try rephrasing it.",
        };
        return;
      }
      yield { type: "done", turns: added, usage };
      return;
    }

    /*
     * Run them together, and return every result in one turn. Splitting tool
     * results across several turns teaches a model to stop asking for more
     * than one at a time, which costs a round trip on every later question.
     */
    const results: ChatBlock[] = [];
    const plans: { itinerary: unknown; inputs: unknown }[] = [];
    for (const call of calls) {
      yield { type: "tool", name: call.name, label: TOOL_LABEL[call.name] ?? "Looking that up" };
    }

    await Promise.all(
      calls.map(async (call, i) => {
        // Every tool_use still needs a tool_result, so the extras are answered
        // rather than dropped.
        const refused =
          i >= MAX_TOOL_CALLS_PER_ROUND
            ? "Too many lookups at once. Ask for at most four at a time."
            : call.name === "request_reservation" && reservationLogged
              ? "One table request per message. Ask them before lodging another."
              : null;
        if (call.name === "request_reservation" && !refused) reservationLogged = true;
        const outcome = refused
          ? { content: { error: refused }, isError: true }
          : await runTool(call.name, call.input, ctx);

        // A successful build carries the itinerary itself off to one side. It
        // never enters the conversation: the model reads the digest, the app
        // renders the card.
        const plan = planFrom(outcome.content);
        if (plan) plans.push(plan);
        if (!outcome.isError) candidates.push(...cardCandidates(call.name, outcome.content));

        results.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: JSON.stringify(outcome.content),
          ...(outcome.isError ? { is_error: true } : {}),
        });
      })
    );

    for (const plan of plans) {
      yield { type: "plan", itinerary: plan.itinerary, inputs: plan.inputs };
    }

    const resultTurn: ChatTurn = { role: "user", content: results };
    added.push(resultTurn);
    messages = [...messages, resultTurn];
  }

  /*
   * Out of rounds. Every pass resends the whole conversation, so a model that
   * keeps searching instead of answering costs more with each attempt; this is
   * a cost ceiling as much as a safety one. Said plainly rather than dressed
   * up, because the user asked something we could not close out.
   */
  yield {
    type: "error",
    message: "I looked but could not settle that one. Try asking for something more specific.",
  };
}
