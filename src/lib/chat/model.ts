import type { ChatTool } from "./tools";

/**
 * One shape for a conversation, whoever is answering it.
 *
 * The chat loop is the only high-volume model call Duro will make, and the
 * providers that could serve it differ by roughly eight times in price. That
 * difference is worth keeping reachable, but not at the cost of a second
 * implementation of the loop, the honesty rules or the tool layer. So the loop
 * speaks these types, and a provider is the thing that translates them.
 *
 * Nothing above this file knows whether it is talking to Anthropic. Swapping
 * provider is an environment variable; it is not a rewrite, and it does not
 * invalidate a stored conversation, because what is stored is this shape
 * rather than any provider's wire format.
 */

export type ChatBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }
  /*
   * What a model that thinks sends ahead of its tool calls. Handed back as it
   * came while one message is being answered, which the provider requires, and
   * never stored: a block is only valid while everything before it is
   * unchanged, and history is trimmed between messages (trimHistory).
   */
  | { type: "thinking"; thinking: string; signature: string }
  | { type: "redacted_thinking"; data: string };

export interface ChatTurn {
  role: "user" | "assistant";
  content: ChatBlock[];
}

/**
 * Why the model stopped. "refusal" is separated from the rest because it and a
 * truncation both arrive as missing text and need opposite fixes, a lesson
 * copy.ts already paid for.
 */
export type StopReason = "end_turn" | "tool_use" | "max_tokens" | "refusal" | "other";

export interface ModelUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  model: string;
  provider: string;
}

export interface ModelReply {
  blocks: ChatBlock[];
  stopReason: StopReason;
  usage: ModelUsage;
}

export interface ModelRequest {
  /** Byte-stable across every request, so it can be cached. */
  system: string;
  tools: ChatTool<never>[];
  messages: ChatTurn[];
  maxTokens: number;
}

export interface Provider {
  readonly id: string;
  readonly model: string;
  send(req: ModelRequest): Promise<ModelReply>;
}

/**
 * Output is the expensive half, at five times the input rate on every provider
 * in the running. A chat turn is a few sentences and a tool call; anything
 * approaching this ceiling has gone wrong rather than gone long.
 */
// Room for a weekend's events listed in full: at 1500 they were cut off and arrived as nothing.
export const MAX_TOKENS = 2500;

/**
 * How many tool calls one user message may set off before the loop gives up.
 *
 * Not a safety valve so much as a cost ceiling: every pass resends the whole
 * conversation, so a model that keeps searching instead of answering costs
 * quadratically. Six is enough for search, detail, hours and a follow-up.
 */
export const MAX_TOOL_ROUNDS = 6;

/**
 * Tool calls run per round. Rounds alone did not bound a message: one reply
 * could ask for any number of catalogue-wide lookups at once, every result
 * then resent on each later round, all for one metered message. Four covers
 * the widest real question (a search, two venues, their hours).
 */
export const MAX_TOOL_CALLS_PER_ROUND = 4;

/**
 * Turns kept before the oldest are dropped.
 *
 * History is resent in full on every request, so an unbounded conversation is
 * an unbounded bill. Trimming is deterministic and free, which is worth more
 * here than a cleverer scheme that costs a summarisation call to run.
 */
export const MAX_HISTORY_TURNS = 20;

/**
 * Which provider answers.
 *
 * Read from the environment rather than decided here, so the eval can put two
 * of them against the same questions without a deploy. Anthropic is the
 * default because it is the one this project already holds credit with.
 */
export function getProvider(): Provider {
  const id = (process.env.CHAT_PROVIDER ?? "anthropic").toLowerCase();

  switch (id) {
    case "deepseek":
      /*
       * Named loudly rather than left to fail on the first message.
       *
       * Setting CHAT_PROVIDER=deepseek without the key produced a generic "we
       * could not reach the assistant" on every single turn, identical to a
       * network failure, a rate limit and an exhausted balance. A
       * misconfiguration that looks like weather is a misconfiguration nobody
       * finds.
       */
      if (!process.env.DEEPSEEK_API_KEY) {
        throw new Error(
          "CHAT_PROVIDER is deepseek but DEEPSEEK_API_KEY is not set. Set the key, or unset CHAT_PROVIDER to use Anthropic."
        );
      }
      return require("./providers/deepseek").deepseekProvider() as Provider;
    case "anthropic":
      return require("./providers/anthropic").anthropicProvider() as Provider;
    default:
      throw new Error(
        `CHAT_PROVIDER is "${id}", which is not a provider. Use "anthropic" or "deepseek".`
      );
  }
}

/** Every text block in a reply, joined. */
export function textOf(blocks: ChatBlock[]): string {
  return blocks
    .filter((b): b is Extract<ChatBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
}

/** A turn as it is kept: without the thinking, which is valid only within the message it answered. */
export function withoutThinking(blocks: ChatBlock[]): ChatBlock[] {
  return blocks.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking");
}

/** The tool calls in a reply, in the order the model made them. */
export function toolCallsOf(blocks: ChatBlock[]): Extract<ChatBlock, { type: "tool_use" }>[] {
  return blocks.filter(
    (b): b is Extract<ChatBlock, { type: "tool_use" }> => b.type === "tool_use"
  );
}

/**
 * Drop anything in a stored history the provider will refuse.
 *
 * A tool_use has to be answered by a tool_result in the very next turn, a
 * tool_result has to answer a tool_use in the one before, and the first turn
 * has to be the user's. A history that breaks any of those comes back as a
 * 400, which the app can only report as the conversation being unusable.
 *
 * 0051 fixed the cause -- turns were stored with one shared timestamp and read
 * back in arbitrary order -- but two things still produce an unanswered
 * tool_use: rows written before that migration, and a run that dies between
 * the model asking for a tool and the result being written. Neither is worth
 * losing a conversation over. Dropping the unmatched block costs the model the
 * memory of one lookup it can redo; refusing costs the whole thread.
 */
export function sanitizeHistory(all: ChatTurn[]): ChatTurn[] {
  /*
   * Find the opening before anything else.
   *
   * A history has to start on something the person actually said, which means
   * a user turn carrying no tool_result -- the turns holding tool results are
   * user-role too, and starting on one orphans it. Trimming the front after
   * the orphan pass rather than before was a bug of exactly that shape: it
   * removed a leading assistant turn and promoted the tool_result answering
   * it, which had been perfectly valid a moment earlier.
   */
  const opens = all.findIndex(
    (t) => t.role === "user" && !t.content.some((b) => b.type === "tool_result")
  );
  const turns = opens <= 0 ? all : all.slice(opens);

  const offered = turns.map(
    (t) =>
      new Set(
        t.content
          .filter((b): b is Extract<ChatBlock, { type: "tool_use" }> => b.type === "tool_use")
          .map((b) => b.id)
      )
  );
  const answered = turns.map(
    (t) =>
      new Set(
        t.content
          .filter((b): b is Extract<ChatBlock, { type: "tool_result" }> => b.type === "tool_result")
          .map((b) => b.tool_use_id)
      )
  );

  const kept = turns
    .map((turn, i) => ({
      ...turn,
      content: turn.content.filter((b) => {
        if (b.type === "tool_use") return answered[i + 1]?.has(b.id) ?? false;
        if (b.type === "tool_result") return offered[i - 1]?.has(b.tool_use_id) ?? false;
        return true;
      }),
    }))
    // A turn whose only content was an orphan is now empty, and an empty turn
    // is itself a 400.
    .filter((turn) => turn.content.length > 0);

  return kept;
}

/**
 * Drop the oldest turns, and hollow out tool results that are no longer being
 * discussed.
 *
 * A tool result is the biggest thing in the history and the least re-read: a
 * venue search matters while the model is choosing from it and is dead weight
 * four turns later, when its conclusions are already in the prose. Replacing
 * the body with a stub keeps the tool_use and tool_result pairing intact,
 * which every provider requires, while removing what it cost to carry.
 *
 * The sanitise runs after the slice, not before. Keeping the last twenty turns
 * can cut between an assistant turn asking for a tool and the turn answering
 * it, which leaves the same orphan at the window's edge that a bad write
 * leaves in the middle.
 */
export function trimHistory(turns: ChatTurn[], keep = MAX_HISTORY_TURNS): ChatTurn[] {
  const recent = sanitizeHistory(turns.slice(-keep));
  const liveFrom = Math.max(0, recent.length - 4);

  return recent.map((turn, i) =>
    i >= liveFrom
      ? turn
      : {
          ...turn,
          content: turn.content.map((b) =>
            b.type === "tool_result"
              ? { ...b, content: "[earlier result, no longer shown]" }
              : b
          ),
        }
  );
}
