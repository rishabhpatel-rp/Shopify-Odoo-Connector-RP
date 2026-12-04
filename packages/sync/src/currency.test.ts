import { describe, expect, it } from "vitest";
import { convertMoney, journalBalanced } from "./currency.js";

describe("currency", () => {
  it("uses Shopify order rate", () => {
    const r = convertMoney({
      source: { amount: "10.00", currencyCode: "EUR" },
      targetCurrency: "USD",
      shopifyRate: 1.1,
      policy: "shopify_order_rate",
    });
    expect(r.amount).toBe("11.00");
    expect(r.rateApplied).toBe(1.1);
  });

  it("same currency is identity", () => {
    const r = convertMoney({
      source: { amount: "5.00", currencyCode: "USD" },
      targetCurrency: "USD",
      policy: "shopify_order_rate",
    });
    expect(r.amount).toBe("5.00");
    expect(r.rateApplied).toBe(1);
  });

  it("throws when Shopify rate missing for FX", () => {
    expect(() =>
      convertMoney({
        source: { amount: "1", currencyCode: "EUR" },
        targetCurrency: "USD",
        policy: "shopify_order_rate",
      }),
    ).toThrow(/E_MAPPING_CURRENCY/);
  });

  it("half-up cents without float drift", () => {
    expect(convertMoney({ source: { amount: "1.005", currencyCode: "USD" }, targetCurrency: "USD", policy: "shopify_order_rate" }).amount).toBe("1.01");
    expect(convertMoney({ source: { amount: "2.675", currencyCode: "USD" }, targetCurrency: "USD", policy: "shopify_order_rate" }).amount).toBe("2.68");
  });

  it("checks journal balance", () => {
    expect(
      journalBalanced([
        { debit: 100, credit: 0 },
        { debit: 0, credit: 95 },
        { debit: 0, credit: 5 },
      ]),
    ).toBe(true);
    expect(journalBalanced([{ debit: 10, credit: 0 }, { debit: 0, credit: 9 }])).toBe(false);
  });
});
