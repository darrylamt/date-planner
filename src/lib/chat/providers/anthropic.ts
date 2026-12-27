import type Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "../../anthropic";
import type { ChatBlock, ModelReply, ModelRequest, Provider, StopReason } from "../model";

/**
 * Claude, behind the common interface.
 *
 * Haiku 5.5, thinking a little, since 27 Dec 2026. Sonnet 5 cost about 3.8 US
 * cents for a question that found the cache gone, six times what the
 * subscription was priced on; this is about 0.2. The same 47 conversations
 * went to both on the same day (npm run chat:eval): 40 came back clean from
 * Haiku and 39 from Sonnet. The owner's word was to switch if the answers did
 * not suffer for it, and they did not.
 *
 * Haiku 4.5 had been passed over because it would not cache a prefix under
 * 4,096 tokens and ours was 2,599. The prefix is over 11,000 now, so any of
 * them caches it.
 *
 * ANTHROPIC_CHAT_MODEL and ANTHROPIC_CHAT_EFFORT override. The eval uses them
 * to put two models to the same questions, and they are the way back: set the
 * model to claude-sonnet-5 on Vercel and redeploy.
 */
const DEFAULT_MODEL = "claude-haiku-5-5";

type Effort = "low" | "medium" | "high";

/** Thinking counts towards max_tokens, so a model that thinks is given this much on top of its answer. */
const THINKING_ROOM = 4000;

/**
 * How a model is told to think.
 *
 * Sonnet 5 and the Opus 4 models: off. Sonnet 5 thinks by default when the
 * parameter is omitted, thinking is billed as output at five times the input
 * rate, and it is read by the user as a pause. It also protects the budget:
 * copy.ts once ran at max_tokens 1500 with thinking on, the thinking consumed
 * the whole allowance, and every plan silently fell back to placeholder prose.
 *
 * Haiku 5.5 and everything newer: on, held down by effort. Most of them
 * refuse "disabled" outright, and on Haiku 5.5 the thinking costs half a
 * dollar a million rather than ten, so it buys care for next to nothing.
 */
function thinkingFor(model: string, effort: Effort) {
  if (/^claude-(sonnet-5|opus-4-\d)$/.test(model)) return { room: 0, params: { thinking: { type: "disabled" as const } } };
  if (/^claude-haiku-4/.test(model)) return { room: 0, params: {} };
  return { room: THINKING_ROOM, params: { output_config: { effort } } };
}

export function anthropicProvider(): Provider {
  const model = process.env.ANTHROPIC_CHAT_MODEL ?? DEFAULT_MODEL;
  const { room, params } = thinkingFor(model, (process.env.ANTHROPIC_CHAT_EFFORT as Effort | undefined) ?? "low");

  return {
    id: "anthropic",
    model,

    async send(req: ModelRequest): Promise<ModelReply> {
      const response = await anthropic.messages.create({
        model,
        max_tokens: req.maxTokens + room,
        ...params,
        system: [
          {
            type: "text",
            text: req.system,
            /*
             * Tools render before system, so one breakpoint on the last system
             * block caches both together. This is the whole prefix and it is
             * byte-identical on every request, which is the only reason it can
             * be cached at all: anything interpolated here, a date or a user
             * id, would invalidate it for every conversation at once.
             */
            cache_control: { type: "ephemeral" },
          },
        ],
        tools: req.tools.map((t) => ({
          name: t.name,
          description: t.description,
          // Through unknown: our JsonSchema is a closed shape and theirs
          // carries an index signature, so the two do not overlap by
          // structure even though the bytes on the wire are identical.
          input_schema: t.parameters as unknown as Anthropic.Tool.InputSchema,
        })),
        messages: withHistoryCached(req.messages.map(toAnthropicTurn)),
      });

      return {
        blocks: fromAnthropicContent(response.content),
        stopReason: stopReasonOf(response.stop_reason),
        usage: {
          input: response.usage.input_tokens,
          output: response.usage.output_tokens,
          cacheRead: response.usage.cache_read_input_tokens ?? 0,
          cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
          model,
          provider: "anthropic",
        },
      };
    },
  };
}

function toAnthropicTurn(turn: {
  role: "user" | "assistant";
  content: ChatBlock[];
}): Anthropic.MessageParam {
  return {
    role: turn.role,
    content: turn.content.map((b): Anthropic.ContentBlockParam => {
      if (b.type === "text") return { type: "text", text: b.text };
      // Exactly as they came: an edited thinking block is refused.
      if (b.type === "thinking") return { type: "thinking", thinking: b.thinking, signature: b.signature };
      if (b.type === "redacted_thinking") return { type: "redacted_thinking", data: b.data };
      if (b.type === "tool_use") {
        return { type: "tool_use", id: b.id, name: b.name, input: b.input as object };
      }
      return {
        type: "tool_result",
        tool_use_id: b.tool_use_id,
        content: b.content,
        ...(b.is_error ? { is_error: true } : {}),
      };
    }),
  };
}

function fromAnthropicContent(content: Anthropic.ContentBlock[]): ChatBlock[] {
  const out: ChatBlock[] = [];
  for (const b of content) {
    if (b.type === "text") out.push({ type: "text", text: b.text });
    else if (b.type === "tool_use") {
      out.push({ type: "tool_use", id: b.id, name: b.name, input: b.input });
    } else if (b.type === "thinking") out.push({ type: "thinking", thinking: b.thinking, signature: b.signature });
    else if (b.type === "redacted_thinking") out.push({ type: "redacted_thinking", data: b.data });
    // Nothing else is expected here: no server tools are offered.
  }
  return out;
}

function stopReasonOf(reason: string | null): StopReason {
  switch (reason) {
    case "end_turn":
    case "stop_sequence":
      return "end_turn";
    case "tool_use":
      return "tool_use";
    case "max_tokens":
      return "max_tokens";
    case "refusal":
      return "refusal";
    default:
      return "other";
  }
}

/**
 * A second cache point on the newest block (owner, 5 Nov 2026: "does each
 * question cost 0.06?"). One question is several calls, a search, a venue,
 * a plan, and each resent everything said so far at full price; with this
 * the next call reads it back at a tenth. The system cache point stays the
 * first of the two.
 */
function withHistoryCached(turns: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const last = turns[turns.length - 1];
  if (!last || typeof last.content === "string" || !last.content.length) return turns;
  const blocks = [...last.content];
  const end = blocks[blocks.length - 1];
  if (end.type !== "text" && end.type !== "tool_result") return turns;
  blocks[blocks.length - 1] = { ...end, cache_control: { type: "ephemeral" } };
  return [...turns.slice(0, -1), { ...last, content: blocks }];
}
