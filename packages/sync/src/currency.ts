/**
 * Multi-currency helpers (plan §22.5).
 * Default policy: use Shopify order/presentment rate; never invent FX silently.
 */

export type CurrencyRatePolicy = "shopify_order_rate" | "odoo_company_rate" | "manual_rate";

export interface MoneyAmount {
  amount: string;
  currencyCode: string;
}

export interface CurrencyConversionInput {
  source: MoneyAmount;
  targetCurrency: string;
  /** Shopify presentment → shop currency rate when available. */
  shopifyRate?: number;
  /** Odoo res.currency.rate when policy = odoo_company_rate. */
  odooRate?: number;
  /** Explicit merchant override when policy = manual_rate. */
  manualRate?: number;
  policy: CurrencyRatePolicy;
}

export interface CurrencyConversionResult {
  amount: string;
  currencyCode: string;
  rateApplied: number;
  policy: CurrencyRatePolicy;
  roundingLine?: { amount: string; reason: string };
}

function pickRate(input: CurrencyConversionInput): number {
  if (input.source.currencyCode === input.targetCurrency) return 1;
  switch (input.policy) {
    case "shopify_order_rate":
      if (input.shopifyRate === undefined || !(input.shopifyRate > 0)) {
        throw new Error("E_MAPPING_CURRENCY: missing Shopify order rate");
      }
      return input.shopifyRate;
    case "odoo_company_rate":
      if (input.odooRate === undefined || !(input.odooRate > 0)) {
        throw new Error("E_MAPPING_CURRENCY: missing Odoo company rate");
      }
      return input.odooRate;
    case "manual_rate":
      if (input.manualRate === undefined || !(input.manualRate > 0)) {
        throw new Error("E_MAPPING_CURRENCY: missing manual rate");
      }
      return input.manualRate;
    default: {
      const _exhaustive: never = input.policy;
      throw new Error(`E_MAPPING_CURRENCY: unknown policy ${_exhaustive}`);
    }
  }
}

/** Convert with explicit rate; never silently recompute taxes. */
export function convertMoney(input: CurrencyConversionInput, roundingTolerance = 0.01): CurrencyConversionResult {
  const rate = pickRate(input);
  const raw = Number.parseFloat(input.source.amount) * rate;
  if (!Number.isFinite(raw)) throw new Error("E_MAPPING_CURRENCY: non-finite conversion");
  const rounded = Math.round(raw * 100) / 100;
  const result: CurrencyConversionResult = {
    amount: rounded.toFixed(2),
    currencyCode: input.targetCurrency,
    rateApplied: rate,
    policy: input.policy,
  };
  const delta = Math.abs(raw - rounded);
  if (delta > roundingTolerance) {
    result.roundingLine = {
      amount: (rounded - raw).toFixed(4),
      reason: "currency_rounding",
    };
  }
  return result;
}

/** Balanced journal check: sum of lines ≈ 0 within tolerance. */
export function journalBalanced(lines: Array<{ debit: number; credit: number }>, tolerance = 0.01): boolean {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return Math.abs(debit - credit) <= tolerance;
}
