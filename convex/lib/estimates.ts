import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { usableValue, type EstimateValues } from "../../src/lib/maritime/estimate";
import { fail } from "./chat";

/** Older cards still work in the browser, but go back to their first inputs on a reload. */
export const MAX_ESTIMATES = 12;

type Inputs = NonNullable<Doc<"conversations">["estimates"]>[number];

export async function estimateOf(ctx: QueryCtx | MutationCtx, inputs: Inputs) {
  const turn = await ctx.db.get(inputs.turnId);
  for (const segment of turn?.segments ?? []) {
    if (segment.type === "estimate" && segment.estimate.toolCallId === inputs.toolCallId) return segment.estimate;
  }
  return null;
}

/** Saves a card's inputs. A blank or half-typed one is dropped, so its charges wait for it. */
export async function saveInputs(ctx: MutationCtx, conversation: Doc<"conversations">, inputs: Inputs, changes: EstimateValues, edited: boolean) {
  const estimate = await estimateOf(ctx, inputs);
  if (!estimate) fail("NOT_FOUND", "That estimate no longer exists.");
  const values = { ...inputs.values };
  for (const [name, value] of Object.entries(changes)) {
    const field = estimate.fields.find(item => item.name === name);
    if (!field) fail("INVALID_INPUT", `The estimate has no field '${name}'. It has: ${estimate.fields.map(item => item.name).join(", ")}.`);
    const usable = usableValue(field, value);
    if (usable !== undefined) values[name] = usable;
    else if (edited) delete values[name];
    else fail("INVALID_INPUT", `'${value.slice(0, 60)}' can't be used for '${name}'.${field.options ? ` Its options are: ${field.options.join(", ")}.` : ""}`);
  }
  await ctx.db.patch(conversation._id, {
    estimates: (conversation.estimates ?? []).map(item => item.toolCallId === inputs.toolCallId ? { ...item, values, edited: item.edited || edited } : item),
  });
  return { estimate, values };
}
