import { z } from "zod";
import { estimateInputSchema, formInputSchema } from "../chat/contracts";
import { calculateChargeBatch, chargeCalculationsSchema } from "../maritime/calculator-batch";
import { compileEstimate, initialValues, type Computed } from "../maritime/estimate";
import { missingRates, withRates, withRatesFirst } from "../maritime/exchange-rate";
import { getVessel, searchVessels } from "../maritime/vessels";
import { ESTIMATE_SHOWN_RESULT, FORM_SHOWN_RESULT, TOOL_DESCRIPTIONS } from "../prompts";
import type { AgentStore } from "./store";
import { conversationWorkspace } from "./workspace";

/** What every tool call of a session receives as `context`, set when the route opens the session. */
export type ToolScope = { turnId: string; ownerId: string; conversationId: string };

type ToolContext = { signal: AbortSignal; executionId: string; sessionId: string; context?: unknown };
type HostTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  idempotent: boolean;
  writes?: boolean;
  execute(input: unknown, context: ToolContext): Promise<unknown> | unknown;
};

/** JSON Schema without the `$schema` key, so the serialized tool list is compact and stable. */
function schema(type: z.ZodType) {
  const { $schema: _ignored, ...json } = z.toJSONSchema(type, { io: "input" }) as Record<string, unknown>;
  void _ignored;
  return json;
}

function scope(context: ToolContext): ToolScope {
  const value = context.context as Partial<ToolScope> | undefined;
  if (typeof value?.turnId !== "string" || typeof value.ownerId !== "string" || typeof value.conversationId !== "string") throw new Error("This session has no conversation scope.");
  return { turnId: value.turnId, ownerId: value.ownerId, conversationId: value.conversationId };
}

const bashInput = z.object({ command: z.string().min(1).max(16 * 1024) }).strict();
const calculationInput = z.object({ calculations: chargeCalculationsSchema }).strict();
const searchInput = z.object({ query: z.string().min(1).max(160), limit: z.number().int().min(1).max(50).default(5) }).strict();
const vesselInput = z.object({ id: z.string().min(1).max(20), id_type: z.enum(["imo", "mmsi"]).default("imo") }).strict();

const estimateChange = z.object({
  title: z.string().max(120).optional().describe("The estimate's title. Default: the newest one."),
  values: z.record(z.string(), z.string().max(120)).describe("New value by field name. Other fields keep theirs."),
}).strict();

export const FORM_TOOL = "ask_user_input" satisfies keyof typeof TOOL_DESCRIPTIONS;
export const ESTIMATE_TOOL = "show_estimate" satisfies keyof typeof TOOL_DESCRIPTIONS;

/** A card's figures as the model reads them. */
export function figures({ charges, totals, converted, complete }: Computed) {
  const outcome = (charge: Computed["charges"][number]) => {
    switch (charge.status) {
      case "ok": return `${charge.currency} ${charge.amount} = ${charge.formula}`;
      case "missing": return `waiting for: ${charge.field}`;
      case "recheck": return `not covered: ${charge.reason}`;
      default: return "can't be calculated from these inputs";
    }
  };
  return {
    charges: Object.fromEntries(charges.map(charge => [charge.label, outcome(charge)])),
    [complete ? "total" : "total_so_far"]: totals.map(total => `${total.currency} ${total.amount}`),
    ...(converted ? { converted: converted.status === "ok" ? `${converted.currency} ${converted.amount} at ${converted.formula}` : `waiting for: ${converted.field}` } : {}),
  };
}

/**
 * The tool list is built once and never varies by user or turn: tool schemas sit
 * near the start of every request, so any change there would invalidate the cache.
 */
export function createTools(deps: { store: AgentStore; fetchImpl?: typeof fetch }): HostTool[] {
  return [
    {
      name: "bash",
      description: TOOL_DESCRIPTIONS.bash,
      inputSchema: schema(bashInput),
      // A rerun after a crash could repeat an append, so libfx never replays it on its own.
      idempotent: false,
      writes: true,
      async execute(input, context) {
        const { command } = bashInput.parse(input);
        const { ownerId, conversationId, turnId } = scope(context);
        const workspace = await conversationWorkspace(deps.store, conversationId, ownerId);
        const result = await workspace.bash(command, context.signal);
        if (result.sources) await deps.store.recordDetails(turnId, result.sources);
        const parts = [result.stdout];
        if (result.stderr) parts.push(`[stderr]\n${result.stderr}`);
        if (result.exitCode !== 0) parts.push(`[exit code ${result.exitCode}]`);
        return parts.filter(Boolean).join("\n") || "[no output]";
      },
    },
    {
      name: "calculate_charge_batch",
      description: TOOL_DESCRIPTIONS.calculate_charge_batch,
      inputSchema: schema(calculationInput),
      idempotent: true,
      execute(input) {
        const { calculations } = calculationInput.parse(input);
        try { return { calculations: calculateChargeBatch(calculations) }; }
        catch (error) { return { error: `Calculation error: ${error instanceof Error ? error.message : "Invalid arithmetic."}` }; }
      },
    },
    {
      name: "search_vessels",
      description: TOOL_DESCRIPTIONS.search_vessels,
      inputSchema: schema(searchInput),
      idempotent: true,
      async execute(input, context) {
        const { query, limit } = searchInput.parse(input);
        const result = await searchVessels(query, limit, { fetchImpl: deps.fetchImpl, abortSignal: context.signal });
        if (typeof result === "string") return result;
        return result.matches;
      },
    },
    {
      name: "get_vessel",
      description: TOOL_DESCRIPTIONS.get_vessel,
      inputSchema: schema(vesselInput),
      idempotent: true,
      async execute(input, context) {
        const { id, id_type } = vesselInput.parse(input);
        const vessel = await getVessel(id, id_type, { fetchImpl: deps.fetchImpl, abortSignal: context.signal });
        if (typeof vessel !== "string" && vessel.fields.length) {
          await deps.store.recordDetails(scope(context).turnId, [], vessel);
        }
        return vessel;
      },
    },
    {
      name: ESTIMATE_TOOL,
      description: TOOL_DESCRIPTIONS[ESTIMATE_TOOL],
      inputSchema: schema(estimateInputSchema),
      idempotent: true,
      writes: true,
      async execute(input, context) {
        const estimate = estimateInputSchema.parse(input);
        const price = compileEstimate(estimate);
        const rates = await missingRates(estimate, { fetchImpl: deps.fetchImpl, signal: context.signal });
        return withRatesFirst(rates, { ...figures(price(initialValues(withRates(estimate, rates)))), next: ESTIMATE_SHOWN_RESULT });
      },
    },
    {
      name: "update_estimate",
      description: TOOL_DESCRIPTIONS.update_estimate,
      inputSchema: schema(estimateChange),
      idempotent: true,
      writes: true,
      async execute(input, context) {
        const { ownerId, conversationId } = scope(context);
        const current = await deps.store.updateEstimate({ conversationId, ownerId, ...estimateChange.parse(input) });
        return current ? figures(compileEstimate(current.estimate)(current.values)) : { error: "There is no such estimate in this conversation. Use show_estimate." };
      },
    },
    {
      name: FORM_TOOL,
      description: TOOL_DESCRIPTIONS[FORM_TOOL],
      inputSchema: schema(formInputSchema),
      idempotent: true,
      writes: true,
      execute(input) {
        formInputSchema.parse(input);
        return FORM_SHOWN_RESULT;
      },
    },
  ];
}
