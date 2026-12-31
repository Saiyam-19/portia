import Decimal from "decimal.js";
import { z } from "zod";
import { calculateTariffExpression } from "./calculator";

export const chargeCalculationsSchema = z.array(z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  expression: z.string().min(1).max(2_000),
  kind: z.enum(["amount", "exact"]),
}).strict()).min(1).max(24);

/** Money is always shown to the paisa/cent and rounded up, never down, so an estimate never falls short. */
export function amount(result: string) {
  const rounded = new Decimal(result).toDecimalPlaces(2, Decimal.ROUND_CEIL);
  return rounded.isZero() ? "0.00" : rounded.toFixed(2);
}

/**
 * Batch only arithmetic, never tariff selection; all results use the same decimal engine.
 * A later $id reference uses the rounded amount, so a total is the sum of the lines as shown.
 */
export function calculateChargeBatch(input: unknown) {
  const calculations = chargeCalculationsSchema.parse(input);
  if (new Set(calculations.map(item => item.id)).size !== calculations.length) {
    throw new Error("Calculation IDs must be unique.");
  }
  const results = new Map<string, string>();
  return calculations.map(({ id, expression, kind }) => {
    const expanded = expression.replace(/\$([a-z][a-z0-9_]{0,39})\b/g, (_, reference: string) => {
      const value = results.get(reference);
      if (value === undefined) throw new Error(`Calculation '${reference}' must appear earlier in the batch.`);
      // Parentheses preserve signs and precedence; values come only from our
      // bounded decimal evaluator, never executable code or model prose.
      return `(${value})`;
    });
    const exact = calculateTariffExpression(expanded);
    const result = kind === "amount" ? amount(exact) : exact;
    results.set(id, result);
    return { id, expression, result };
  });
}
