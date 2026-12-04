import Anthropic from "@anthropic-ai/sdk";
import type { BetaContentBlock, BetaContentBlockParam, BetaMessage, BetaMessageParam, BetaTextBlockParam, BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { UsageLedger } from "./transport";

type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
type ToolCall = { id: string; function: { name: string; arguments: string } };
type Parts = string | Array<{ type: string; text?: string }>;
type ChatMessage =
  | { role: "system"; content: Parts }
  | { role: "user"; content: Parts }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[]; reasoning_details?: Array<{ format?: string; data?: string }> }
  | { role: "tool"; content: string; tool_call_id: string };
type ChatBody = {
  model: string;
  messages: ChatMessage[];
  max_tokens?: number;
  tools?: Array<{ function: { name: string; description?: string; parameters: Record<string, unknown> } }>;
  tool_choice?: unknown;
};

/** libfx replays an assistant message's `reasoning_details` verbatim, so Claude's full turn rides in one entry of this format. */
const REPLAY_FORMAT = "anthropic-messages-v1";
type Replay = { id: string; content: BetaContentBlockParam[] };

/** Opus 5.5 and Sonnet 5.5 defaults, pinned so they never drift: an effort change starts the messages cache over. */
const EFFORT: Record<string, "medium" | "high"> = { "claude-opus-5-5": "medium", "claude-sonnet-5-5": "high" };

const BETAS = [
  "server-side-fallback-2026-07-01",
  // A thinking block whose history no longer matches is dropped instead of failing the request.
  // Conversations never switch models and compaction keeps only a summary, so this is a safety net.
  "thinking-binding-controls-2026-08-01",
  // Each response says why its prompt missed the previous request's cache.
  "cache-diagnosis-2026-04-07",
];

function text(content: ChatMessage["content"]): string {
  if (typeof content === "string" || content === null) return content ?? "";
  return content.map(part => {
    if (part.type !== "text" || typeof part.text !== "string") throw new Error(`Unsupported message part: ${part.type}`);
    return part.text;
  }).join("");
}

function replayOf(message: Extract<ChatMessage, { role: "assistant" }>): Replay | null {
  const entry = message.reasoning_details?.find(detail => detail.format === REPLAY_FORMAT);
  return entry?.data ? JSON.parse(entry.data) as Replay : null;
}

/**
 * After a mid-turn fallback, the declining model's thinking and tool calls before
 * the last `fallback` block are not sent back (nor answered); its text and the
 * fallback markers stay in place.
 */
function echoable(content: BetaContentBlock[]): BetaContentBlockParam[] {
  const last = content.findLastIndex(block => block.type === "fallback");
  return content.filter((block, index) => index >= last || block.type === "text" || block.type === "fallback") as BetaContentBlockParam[];
}

/** The blocks a turn answers to: tool calls after the last fallback hop. */
function liveToolUses(content: BetaContentBlock[]) {
  const last = content.findLastIndex(block => block.type === "fallback");
  return content.slice(last + 1).filter(block => block.type === "tool_use");
}

/**
 * libfx's chat-completions history as a Messages API request. Every step is
 * deterministic and append-only: the same history always renders the same
 * prefix, so each request reads the previous one's cache.
 */
function toMessages(body: ChatBody) {
  const system: BetaTextBlockParam[] = [];
  const messages: BetaMessageParam[] = [];
  let previousId: string | null = null;
  const user = (blocks: BetaContentBlockParam[]) => {
    const last = messages.at(-1);
    if (last?.role === "user" && Array.isArray(last.content)) last.content.push(...blocks);
    else messages.push({ role: "user", content: blocks });
  };
  for (const message of body.messages) {
    if (message.role === "system") {
      if (messages.length) messages.push({ role: "system", content: text(message.content) });
      else system.push({ type: "text", text: text(message.content) });
    } else if (message.role === "user") {
      const value = text(message.content);
      if (value) user([{ type: "text", text: value }]);
    } else if (message.role === "tool") {
      user([{ type: "tool_result", tool_use_id: message.tool_call_id, content: message.content || "[no output]" }]);
    } else {
      const replay = replayOf(message);
      if (replay) previousId = replay.id;
      // A turn from another provider (LLM_PROVIDER switched mid-conversation) is rebuilt from its text and tool calls.
      const content = replay?.content ?? [
        ...(message.content ? [{ type: "text" as const, text: message.content }] : []),
        ...(message.tool_calls ?? []).map(call => ({ type: "tool_use" as const, id: call.id, name: call.function.name, input: JSON.parse(call.function.arguments || "{}") as unknown })),
      ];
      messages.push({ role: "assistant", content });
    }
  }
  // Tools and the system prompt never change, so this breakpoint is shared by every conversation.
  if (system.length) system[system.length - 1] = { ...system.at(-1)!, cache_control: { type: "ephemeral" } };
  return { system, messages, previousId };
}

const encoder = new TextEncoder();
const chunk = (id: string, model: string, rest: Record<string, unknown>) =>
  encoder.encode(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model, ...rest })}\n\n`);
const delta = (value: Record<string, unknown>, finish: string | null = null) => ({ choices: [{ index: 0, delta: value, finish_reason: finish }] });

const FINISH: Record<string, string> = { end_turn: "stop", stop_sequence: "stop", tool_use: "tool_calls", max_tokens: "length", refusal: "stop" };

function errorResponse(error: unknown): Response {
  if (!(error instanceof Anthropic.APIError) || error.status === undefined) throw error;
  const headers = new Headers({ "content-type": "application/json" });
  const retryAfter = error.headers?.get("retry-after");
  if (retryAfter) headers.set("retry-after", retryAfter);
  return new Response(JSON.stringify({ error: { code: error.status, message: error.message } }), { status: error.status, headers });
}

/**
 * The fetch libfx uses when `LLM_PROVIDER=anthropic`: each chat completion runs as
 * a streamed Messages API call on Claude and comes back as the OpenAI-style SSE
 * libfx reads. The full assistant turn (thinking signatures, tool calls, fallback
 * markers) travels in `reasoning_details` and is replayed unchanged next request.
 */
export function createAnthropicFetch(options: { apiKey: string; ledger: UsageLedger; log: (message: string, detail?: unknown) => void }): Fetch {
  // libfx owns retries, so a 429 or 529 comes straight back as its HTTP status.
  const client = new Anthropic({ apiKey: options.apiKey, maxRetries: 0 });
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const raw = typeof init?.body === "string" ? init.body : init?.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : null;
    if (!url.endsWith("/chat/completions") || raw === null) return new Response("Not found", { status: 404 });
    const body = JSON.parse(raw) as ChatBody;
    const { system, messages, previousId } = toMessages(body);
    const tools: BetaTool[] = (body.tools ?? []).map(({ function: tool }) => ({ name: tool.name, description: tool.description, input_schema: tool.parameters as BetaTool.InputSchema }));
    const stream = client.beta.messages.stream({
      model: body.model,
      max_tokens: body.max_tokens ?? 16_000,
      system,
      messages,
      ...(tools.length ? { tools, tool_choice: { type: body.tool_choice === "none" ? "none" : "auto" } } : {}),
      // Caches the whole history at its last block, on top of the tools + system breakpoint.
      cache_control: { type: "ephemeral" },
      thinking: { type: "adaptive", display: "summarized", block_binding: { prefix_mismatch_behavior: "drop_block" } },
      ...(EFFORT[body.model] ? { output_config: { effort: EFFORT[body.model] } } : {}),
      // On a policy decline, Anthropic reruns the request on the model's default fallback.
      fallbacks: "default",
      diagnostics: { previous_message_id: previousId },
      betas: BETAS,
    }, { signal: init?.signal ?? undefined });

    const events = stream[Symbol.asyncIterator]();
    let first: IteratorResult<Anthropic.Beta.Messages.BetaRawMessageStreamEvent>;
    try { first = await events.next(); }
    catch (error) { return errorResponse(error); }

    const sse = new ReadableStream<Uint8Array>({
      async start(controller) {
        let id = "";
        let wroteText = false;
        try {
          for (let next = first; !next.done; next = await events.next()) {
            const event = next.value;
            if (event.type === "message_start") id = event.message.id;
            else if (event.type === "content_block_delta" && event.delta.type === "thinking_delta" && event.delta.thinking) {
              // OpenRouter's field for reasoning text, which libfx turns into reasoning_delta lines.
              controller.enqueue(chunk(id, body.model, delta({ role: "assistant", reasoning: event.delta.thinking })));
            }
            else if (event.type === "content_block_delta" && event.delta.type === "text_delta" && event.delta.text) {
              controller.enqueue(chunk(id, body.model, delta({ role: "assistant", content: event.delta.text })));
              wroteText = true;
            }
          }
          const message: BetaMessage = await stream.finalMessage();
          finish(controller, message, wroteText);
        } catch (error) {
          controller.error(error);
        }
      },
      cancel() { stream.abort(); },
    });

    function finish(controller: ReadableStreamDefaultController<Uint8Array>, message: BetaMessage, wroteText: boolean) {
      const { id, usage } = message;
      const emit = (rest: Record<string, unknown>) => controller.enqueue(chunk(id, body.model, rest));
      const miss = message.diagnostics?.cache_miss_reason;
      if (miss && previousId) options.log("anthropic cache miss", { model: body.model, previousId, id, miss });
      if (message.stop_reason === "refusal" && !wroteText) emit(delta({ role: "assistant", content: "I can't help with that request." }));
      const replay: Replay = { id, content: echoable(message.content) };
      emit(delta({ reasoning_details: [{ type: "reasoning.encrypted", format: REPLAY_FORMAT, data: JSON.stringify(replay), index: 0 }] }));
      const calls = liveToolUses(message.content);
      if (calls.length) {
        emit(delta({ tool_calls: calls.map((call, index) => ({ index, id: call.id, type: "function", function: { name: call.name, arguments: JSON.stringify(call.input) } })) }));
      }
      emit(delta({}, FINISH[message.stop_reason ?? ""] ?? "stop"));
      const cacheRead = usage.cache_read_input_tokens ?? 0;
      const cacheWrite = usage.cache_creation_input_tokens ?? 0;
      const promptTokens = usage.input_tokens + cacheRead + cacheWrite;
      options.ledger.record(id, { inputTokens: promptTokens, outputTokens: usage.output_tokens, cacheReadTokens: cacheRead, cacheWriteTokens: cacheWrite });
      emit({
        choices: [],
        usage: { prompt_tokens: promptTokens, completion_tokens: usage.output_tokens, total_tokens: promptTokens + usage.output_tokens, prompt_tokens_details: { cached_tokens: cacheRead, cache_write_tokens: cacheWrite } },
      });
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    }

    return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
}
