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

// Parse a decimal money string to integer cents (half-up on 3rd+ fractional digit); NaN if malformed.
function parseMoneyCents(s: string): number {
  const t = s.trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return NaN;
  const neg = t.startsWith("-");
  const body = t.replace(/^[+-]/, "");
  const dot = body.indexOf(".");
  const intPart = dot < 0 ? body : body.slice(0, dot);
  const fracPart = dot < 0 ? "" : body.slice(dot + 1);
  let cents = Number(intPart || "0") * 100 + Number((fracPart + "00").slice(0, 2));
  if (fracPart.length > 2 && Number(fracPart[2]) >= 5) cents += 1;
  return neg ? -cents : cents;
}

/** Convert with explicit rate; never silently recompute taxes. Integer-cents math (no float drift); round half-up to target cents. */
export function convertMoney(input: CurrencyConversionInput, roundingTolerance = 0.01): CurrencyConversionResult {
  const rate = pickRate(input);
  const srcCents = parseMoneyCents(input.source.amount);
  const rawCents = srcCents * rate; // target cents before rounding
  if (!Number.isFinite(rawCents)) throw new Error("E_MAPPING_CURRENCY: non-finite conversion");
  const roundedCents = Math.round(rawCents);
  const raw = rawCents / 100;
  const rounded = roundedCents / 100;
  const result: CurrencyConversionResult = {
    amount: (roundedCents / 100).toFixed(2),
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
