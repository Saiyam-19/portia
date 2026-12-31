import type { EstimateInput } from "../chat/contracts";
import { amount } from "./calculator-batch";
import { calculateTariffExpression } from "./calculator";
import { compileFormula, grouped, NeedsRecheck, type Reference, type Resolved } from "./formula";

export type EstimateValues = Record<string, string>;

type Outcome =
  | { status: "ok"; amount: string; formula: string }
  /** Waiting for an input, named by its label. */
  | { status: "missing"; field: string }
  /** The schedule has to be read again for these inputs. */
  | { status: "recheck"; reason: string }
  | { status: "error" };
/** `converted` is the amount in the card's one currency, once its exchange rate is known. */
export type Charge = { id: string; label: string; currency: string; converted?: string } & Outcome;
export type Computed = {
  charges: Charge[];
  totals: Array<{ currency: string; amount: string; converted?: string }>;
  /** The totals together, in one currency, or the exchange rate that is still missing. `formula` is the rate used. */
  converted?: { currency: string } & Extract<Outcome, { status: "ok" | "missing" }>;
  complete: boolean;
};

class Missing extends Error {}

const trimmed = (value: string) => value.includes(".") ? value.replace(/\.?0*$/, "") : value;
// A percentage is divided by 100 in its formula, so showing the sign there would say it twice.
const withUnit = (value: string, unit?: string) => !unit || unit === "%" ? value : `${value} ${value === "1" ? unit.replace(/s$/, "") : unit}`;

/** What an input holds if it can be used: a non-negative number, a listed option or a real date. */
export function usableValue(field: EstimateInput["fields"][number], raw: string | undefined): string | undefined {
  const value = raw?.trim() ?? "";
  if (field.type === "number") return /^(\d+(\.\d*)?|\.\d+)$/.test(value) && value.length <= 18 ? trimmed(value.replace(/^0+(?=\d)/, "").replace(/^\./, "0.")) : undefined;
  if (field.type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? value : undefined;
  return field.options?.includes(value) ? value : undefined;
}

/** Inputs as the card first shows them. */
export function initialValues(estimate: EstimateInput): EstimateValues {
  return Object.fromEntries(estimate.fields.flatMap(field => field.value ? [[field.name, field.value]] : []));
}

/**
 * Checks a card's formulas once and returns the function that prices it, which runs in the
 * browser on every edit. The server runs the same code before a card is shown.
 */
export function compileEstimate(estimate: EstimateInput): (values: EstimateValues) => Computed {
  const fields = new Map(estimate.fields.map(field => [field.name, field]));
  const seen = new Map<string, Reference>(estimate.fields.map(field => [field.name,
    field.type === "number" ? { type: "number" } : field.type === "date" ? { type: "date" } : { type: "choice", options: field.options ?? [] }]));
  const used = new Set<string>();
  const lines = estimate.lines.map(line => {
    if (seen.has(line.id)) throw new Error(`'${line.id}' is used twice. Every field and line needs its own name.`);
    if (line.kind === "amount" && !line.label) throw new Error(`Line '${line.id}' is a charge, so it needs a label.`);
    try {
      const formula = compileFormula(line.formula, name => {
        const reference = seen.get(name);
        if (!reference) throw new Error(`$${name} isn't a field or an earlier line.`);
        return reference;
      });
      for (const name of formula.references) used.add(name);
      seen.set(line.id, { type: "number" });
      return { ...line, formula };
    } catch (error) {
      throw new Error(`Line '${line.id}': ${(error as Error).message}`);
    }
  });
  if (!lines.some(line => line.kind === "amount")) throw new Error("Add at least one charge (kind 'amount').");
  const currencies = new Map(lines.filter(line => line.kind === "amount").map(line => [line.id, line.currency ?? "INR"]));
  const { convert } = estimate;
  const foreign = [...new Set(currencies.values())].filter(currency => currency !== convert?.to);
  if (convert) {
    for (const currency of foreign) {
      const rate = fields.get(convert.rates[currency] ?? "");
      if (rate?.type !== "number") throw new Error(`convert needs a number field with the ${currency} to ${convert.to} rate.`);
      used.add(rate.name);
    }
  }
  const idle = estimate.fields.filter(field => !used.has(field.name));
  if (idle.length) throw new Error(`No line uses ${idle.map(field => `$${field.name}`).join(", ")}. Leave out details that don't change a charge.`);

  return values => {
    const results = new Map<string, Resolved | Error>();
    const rateField = (currency: string) => fields.get(convert?.rates[currency] ?? "");
    const inOne = (currency: string, value: string) => {
      if (currency === convert?.to) return value;
      const field = rateField(currency);
      const rate = field && usableValue(field, values[field.name]);
      return rate && amount(calculateTariffExpression(`(${value}) * ${rate}`));
    };
    const add = (amounts: string[]) => amount(amounts.reduce((total, next) => calculateTariffExpression(`(${total}) + (${next})`)));
    const charges: Charge[] = [];
    const value = (name: string): Resolved => {
      const field = fields.get(name);
      if (field) {
        const input = usableValue(field, values[name]);
        if (input === undefined) throw new Missing(field.label);
        return field.type === "number" ? { number: input, shown: withUnit(grouped(input), field.unit) } : { text: input };
      }
      const result = results.get(name)!;
      if (result instanceof Error) throw result;
      return result;
    };
    for (const { id, label = "", kind, unit, formula } of lines) {
      let outcome: Outcome;
      try {
        const { result, shown } = formula.evaluate(value);
        const final = kind === "amount" ? amount(result) : result;
        results.set(id, { number: final, shown: kind === "amount" ? grouped(final) : withUnit(grouped(trimmed(calculateTariffExpression(`round(${final}, 6)`))), unit) });
        outcome = { status: "ok", amount: final, formula: shown };
      } catch (error) {
        results.set(id, error as Error);
        outcome = error instanceof Missing ? { status: "missing", field: error.message }
          : error instanceof NeedsRecheck ? { status: "recheck", reason: error.message } : { status: "error" };
      }
      if (kind === "amount") {
        const currency = currencies.get(id)!;
        charges.push({ id, label, currency, ...outcome, ...(outcome.status === "ok" ? {
          converted: inOne(currency, outcome.amount),
          formula: outcome.formula.replace(/\d{1,3}(?:,\d{3})+/g, number => grouped(number.replaceAll(",", ""), currency)),
        } : {}) });
      }
    }
    // A currency with nothing priced yet has no total: 0.00 would read as free.
    const sums = [...new Set(currencies.values())].flatMap(currency => {
      const priced = charges.flatMap(charge => charge.currency === currency && charge.status === "ok" ? [charge] : []);
      if (!priced.length) return [];
      // Each charge is converted by itself, so the converted lines add up to the converted total as shown.
      const inOneCurrency = priced.flatMap(charge => charge.converted ? [charge.converted] : []);
      return [{ currency, amount: add(priced.map(charge => charge.amount)), ...(inOneCurrency.length === priced.length ? { converted: add(inOneCurrency) } : {}) }];
    });
    // Nor does one whose charges are all nil, such as USD for a coastal ship, unless every charge is.
    const due = sums.filter(total => total.amount !== "0.00");
    const complete = charges.every(charge => charge.status === "ok");
    const totals = due.length || !complete ? due : sums.slice(0, 1);
    let converted: Computed["converted"];
    const abroad = totals.filter(total => total.currency !== convert?.to);
    if (convert && abroad.length) {
      const missing = abroad.find(total => total.converted === undefined);
      converted = missing ? { currency: convert.to, status: "missing", field: rateField(missing.currency)!.label } : {
        currency: convert.to, status: "ok", amount: add(totals.map(total => total.converted!)),
        formula: abroad.map(({ currency }) => `1 ${currency} = ${usableValue(rateField(currency)!, values[rateField(currency)!.name])} ${convert.to}`).join(", "),
      };
    }
    return { charges, totals, ...(converted ? { converted } : {}), complete };
  };
}
