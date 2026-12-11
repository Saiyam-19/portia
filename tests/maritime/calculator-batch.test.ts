import { describe, expect, it } from "vitest";
import { calculateChargeBatch } from "../../src/lib/maritime/calculator-batch";

describe("batched tariff arithmetic", () => {
  it("rounds every amount up to two decimals, and totals the rounded lines", () => {
    expect(calculateChargeBatch([
      { id: "grt_units", expression: "ceil(20001 / 100)", kind: "exact" },
      { id: "port_dues", expression: "$grt_units * 10.5366", kind: "amount" },
      { id: "pilotage", expression: "20000 * 17.28971", kind: "amount" },
      { id: "rebate", expression: "-10.123", kind: "amount" },
      { id: "total", expression: "$port_dues + $pilotage + $rebate", kind: "amount" },
    ]).map(row => row.result)).toEqual(["201", "2117.86", "345794.20", "-10.12", "347901.94"]);
  });

  it("preserves decimal precision, reference precedence, rounding, caps and GST arithmetic", () => {
    const rows = calculateChargeBatch([
      { id: "net", expression: "0.1 + 0.2", kind: "exact" },
      { id: "negative", expression: "-2", kind: "exact" },
      { id: "squared", expression: "$negative ** 2", kind: "exact" },
      { id: "berth", expression: "min(20000 * 0.1 * 90, 1000000)", kind: "exact" },
      { id: "gst", expression: "round($berth * 0.18, 2)", kind: "exact" },
      { id: "total", expression: "$berth + $gst", kind: "exact" },
    ]);
    expect(rows.map(row => row.result)).toEqual(["0.3", "-2", "4", "180000.0", "32400.00", "212400.00"]);
  });

  it("fails closed for bad references or arithmetic rather than returning a partial total", () => {
    for (const calculations of [
      [{ id: "x", expression: "$missing + 1", kind: "exact" }],
      [{ id: "x", expression: "$x + 1", kind: "exact" }],
      [{ id: "x", expression: "$y", kind: "exact" }, { id: "y", expression: "1", kind: "exact" }],
      [{ id: "x", expression: "1", kind: "exact" }, { id: "x", expression: "2", kind: "exact" }],
      [{ id: "x", expression: "1 / 0", kind: "exact" }, { id: "total", expression: "$x + 1", kind: "exact" }],
      [{ id: "x", expression: "__import__('os')", kind: "exact" }],
      [{ id: "__proto__", expression: "1", kind: "exact" }],
      Array.from({ length: 25 }, (_, index) => ({ id: `x${index}`, expression: "1", kind: "exact" })),
    ]) expect(() => calculateChargeBatch(calculations)).toThrow();
  });
});
