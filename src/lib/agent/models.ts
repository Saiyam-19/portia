type Env = Record<string, string | undefined>;

/** The one model behind Berthwise: every chat and every file conversion runs on it. The UI never names it. */
export const MODEL = "claude-sonnet-5-6";
/** Sent on every request, because the model's own default is `medium`. Changing it starts every conversation's cache over. */
export const EFFORT = "high";

/**
 * The context window libfx plans against, inside Claude's 1M. It compacts when a request
 * reaches 80% of the usable window (the window minus the output reserve):
 * 0.8 × (525k − 25k) = 400k tokens. The first request after a compaction writes the new,
 * shorter prefix to the cache.
 */
const CONTEXT_WINDOW = 525_000;

/** `PORTIA_CONTEXT_WINDOW` shrinks the window to exercise compaction locally. */
export function contextLimits(env: Env = process.env) {
  const override = Number(env.PORTIA_CONTEXT_WINDOW);
  const contextWindow = Number.isInteger(override) && override >= 16_000 ? Math.min(override, CONTEXT_WINDOW) : CONTEXT_WINDOW;
  const maxOutputTokens = Math.min(25_000, Math.floor(contextWindow / 4));
  return { contextWindow, maxOutputTokens, compactAt: Math.floor(0.8 * (contextWindow - maxOutputTokens)) };
}

export type ModelMode = "mock" | "live";

/**
 * The mock is the default; real inference needs an explicit, paid-usage opt-in and
 * the key. `openrouter` is the mode's former name, kept for existing envs.
 */
export function modelMode(env: Env = process.env): ModelMode {
  if (env.PORTIA_MODEL_MODE !== "live" && env.PORTIA_MODEL_MODE !== "openrouter") return "mock";
  if (env.LLM_ALLOW_PAID !== "true" || !env.ANTHROPIC_API_KEY) throw new Error("PORTIA_MODEL_MODE=live requires LLM_ALLOW_PAID=true and ANTHROPIC_API_KEY.");
  return "live";
}

/** libfx's OpenAI-style provider. The agent's fetch turns its requests into Messages API calls. */
export function customProvider(env: Env = process.env) {
  const { contextWindow, maxOutputTokens } = contextLimits(env);
  return {
    name: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    models: { [MODEL]: { contextWindow, maxOutputTokens, supportsToolUse: true } },
  };
}
