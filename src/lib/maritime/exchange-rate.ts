import { z } from "zod";
import type { EstimateDefinition, EstimateInput } from "../chat/contracts";

/** Free and keyless, updated daily: https://github.com/fawazahmed0/exchange-api. The second host is its documented fallback. */
const SOURCES = ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest", "https://latest.currency-api.pages.dev"];
const TIMEOUT_MS = 3_000;

/** `value` is units of the target currency for one of the other, and `date` the day it was published. */
export type ExchangeRate = { value: string; date: string };

type Options = { fetchImpl?: typeof fetch; signal?: AbortSignal };

/** The latest daily market rate, or null when neither host has one: the card's field then stays empty. */
export async function latestRate(from: string, to: string, { fetchImpl = fetch, signal }: Options = {}): Promise<ExchangeRate | null> {
  const [base, target] = [from.toLowerCase(), to.toLowerCase()];
  const body = z.object({ date: z.iso.date(), [base]: z.object({ [target]: z.number().positive() }) });
  for (const source of SOURCES) {
    try {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      // The CDN lets a browser keep "latest" for a week, so always check for a newer one.
      const response = await fetchImpl(`${source}/v1/currencies/${base}.min.json`, { cache: "no-cache", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
      if (!response.ok) continue;
      const parsed = body.parse(await response.json()) as { date: string } & Record<string, Record<string, number>>;
      return { value: String(Number(parsed[base]![target]!.toPrecision(6))), date: parsed.date };
    } catch { signal?.throwIfAborted(); }
  }
  return null;
}

/** Rates for the exchange-rate fields a new card leaves empty, by field name. */
export async function missingRates({ convert, fields }: EstimateInput, options?: Options): Promise<Record<string, ExchangeRate>> {
  const empty = Object.entries(convert?.rates ?? {}).filter(([, name]) => fields.some(field => field.name === name && !field.value));
  const found = await Promise.all(empty.map(async ([currency, name]) => [name, await latestRate(currency, convert!.to, options)] as const));
  return Object.fromEntries(found.flatMap(([name, rate]) => rate ? [[name, rate]] : []));
}

/**
 * What show_estimate returns to the model, with the rates in front: libfx's stream carries only about the first
 * 200 characters of a tool's result, and `ratesIn` reads them back from there to publish the card.
 */
export function withRatesFirst<R extends object>(rates: Record<string, ExchangeRate>, result: R) {
  const exchange_rates = Object.entries(rates).map(([name, { value, date }]) => `${name} = ${value} of ${date}`).join("; ");
  return exchange_rates ? { exchange_rates, ...result } : result;
}

/** A rate that was cut off has no full date and is left out. */
export function ratesIn(result = ""): Record<string, ExchangeRate> {
  const text = /^\{"exchange_rates":"([^"]*)/.exec(result)?.[1] ?? "";
  return Object.fromEntries([...text.matchAll(/(\w+) = ([\d.]+) of (\d{4}-\d{2}-\d{2})/g)].map(([, name, value, date]) => [name!, { value: value!, date: date! }]));
}

/** The card with those rates as starting values. They are kept with it, so an estimate doesn't change from one day to the next. */
export function withRates<E extends EstimateInput>(estimate: E, rates: Record<string, ExchangeRate>): E & Pick<EstimateDefinition, "rateDates"> {
  if (!Object.keys(rates).length) return estimate;
  return {
    ...estimate,
    fields: estimate.fields.map(field => rates[field.name] ? { ...field, value: rates[field.name]!.value } : field),
    rateDates: Object.fromEntries(Object.entries(rates).map(([name, rate]) => [name, rate.date])),
  };
}
