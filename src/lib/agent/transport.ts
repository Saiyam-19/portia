type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type CallUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

/**
 * libfx reports input and output tokens but not cached ones, so the transport reads
 * the provider's usage chunk itself and keeps it here, keyed by generation id, until
 * the `model.end` hook for that call collects it.
 */
export class UsageLedger {
  private readonly entries = new Map<string, CallUsage>();
  record(generationId: string, usage: CallUsage) {
    this.entries.set(generationId, usage);
    if (this.entries.size > 512) this.entries.delete(this.entries.keys().next().value!);
  }
  take(generationId: string | null | undefined): CallUsage | undefined {
    if (!generationId) return undefined;
    const usage = this.entries.get(generationId);
    this.entries.delete(generationId);
    return usage;
  }
}

function readUsage(chunk: Record<string, unknown>): CallUsage | null {
  const usage = chunk.usage as Record<string, unknown> | undefined;
  if (!usage) return null;
  const details = (usage.prompt_tokens_details ?? {}) as Record<string, unknown>;
  const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;
  return {
    inputTokens: number(usage.prompt_tokens),
    outputTokens: number(usage.completion_tokens),
    cacheReadTokens: number(details.cached_tokens),
    cacheWriteTokens: number(details.cache_write_tokens),
  };
}

/** Passes the SSE body through unchanged while recording the usage chunk. */
function observeUsage(response: Response, ledger: UsageLedger): Response {
  if (!response.ok || !response.body) return response;
  const decoder = new TextDecoder();
  let buffer = "";
  const scan = (final: boolean) => {
    const lines = buffer.split("\n");
    buffer = final ? "" : lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ") || !line.includes("\"usage\"")) continue;
      try {
        const chunk = JSON.parse(line.slice(6)) as Record<string, unknown>;
        const usage = readUsage(chunk);
        if (usage && typeof chunk.id === "string") ledger.record(chunk.id, usage);
      } catch { /* not a JSON event */ }
    }
  };
  const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(bytes, controller) {
      buffer += decoder.decode(bytes, { stream: true });
      scan(false);
      controller.enqueue(bytes);
    },
    flush() { buffer += decoder.decode(); scan(true); },
  }));
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

/**
 * The fetch libfx uses when something other than Claude answers: the mock, or a test's
 * stand-in. It hands `upstream` the request as text and records the usage it reports.
 */
export function createTransport(options: { upstream: Fetch; ledger: UsageLedger }): Fetch {
  return async (input, init) => {
    const body = init?.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : init?.body;
    return observeUsage(await options.upstream(input, { ...init, body }), options.ledger);
  };
}
