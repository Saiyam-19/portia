import type { ModelAlias } from "../chat/contracts";

type Env = Record<string, string | undefined>;

/** Who serves Model 1 and Model 2: OpenRouter's shared models, or Claude straight from Anthropic's API. */
export type LlmProvider = "openrouter" | "anthropic";

export function llmProvider(env: Env = process.env): LlmProvider {
  return env.LLM_PROVIDER === "anthropic" ? "anthropic" : "openrouter";
}

/** The model behind each alias, per provider. The UI and the model only ever say "Model 1" and "Model 2". */
const MODEL_IDS: Record<LlmProvider, Record<ModelAlias, string>> = {
  openrouter: { "model-1": "openai/gpt-6.1-terra", "model-2": "deepseek/deepseek-v4.1-flash-1017" },
  anthropic: { "model-1": "claude-opus-5-5", "model-2": "claude-sonnet-5-5" },
};

export function modelIds(env: Env = process.env) {
  return MODEL_IDS[llmProvider(env)];
}

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
/** Bound OpenRouter's credit preauthorization; libfx keeps its existing 25k compaction reserve. */
export const MAX_REQUEST_OUTPUT_TOKENS = 8192;

/**
 * The context window libfx plans against. It compacts when a request reaches 80% of
 * the usable window (the window minus the output reserve): 0.8 × (400k − 25k) = 300k
 * tokens on OpenRouter's models, and 0.8 × (525k − 25k) = 400k on Claude's 1M window.
 * The first request after a compaction writes the new, shorter prefix to the cache.
 */
const CONTEXT_WINDOW: Record<LlmProvider, number> = { openrouter: 400_000, anthropic: 525_000 };

/** `PORTIA_CONTEXT_WINDOW` shrinks the window to exercise compaction locally. */
export function contextLimits(env: Env = process.env) {
  const max = CONTEXT_WINDOW[llmProvider(env)];
  const override = Number(env.PORTIA_CONTEXT_WINDOW);
  const contextWindow = Number.isInteger(override) && override >= 16_000 ? Math.min(override, max) : max;
  const maxOutputTokens = Math.min(25_000, Math.floor(contextWindow / 4));
  return { contextWindow, maxOutputTokens, compactAt: Math.floor(0.8 * (contextWindow - maxOutputTokens)) };
}

export type ModelMode = "mock" | "live";

const API_KEY: Record<LlmProvider, "OPENROUTER_API_KEY" | "ANTHROPIC_API_KEY"> = { openrouter: "OPENROUTER_API_KEY", anthropic: "ANTHROPIC_API_KEY" };

/**
 * The mock is the default; real inference needs an explicit, paid-usage opt-in and
 * the provider's key. `openrouter` is the mode's former name, kept for existing envs.
 */
export function modelMode(env: Env = process.env): ModelMode {
  if (env.PORTIA_MODEL_MODE !== "live" && env.PORTIA_MODEL_MODE !== "openrouter") return "mock";
  const key = API_KEY[llmProvider(env)];
  if (env.LLM_ALLOW_PAID !== "true" || !env[key]) throw new Error(`PORTIA_MODEL_MODE=live requires LLM_ALLOW_PAID=true and ${key}.`);
  return "live";
}

/** libfx's OpenAI-style provider. With Anthropic, the agent's fetch turns its requests into Messages API calls. */
export function customProvider(env: Env = process.env) {
  const { contextWindow, maxOutputTokens } = contextLimits(env);
  return {
    name: llmProvider(env),
    baseUrl: llmProvider(env) === "anthropic" ? "https://api.anthropic.com/v1" : OPENROUTER_BASE_URL,
    models: Object.fromEntries(Object.values(modelIds(env)).map(id => [id, { contextWindow, maxOutputTokens, supportsToolUse: true }])),
  };
}
