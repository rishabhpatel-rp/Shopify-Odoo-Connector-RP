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
    roundingLine?: {
        amount: string;
        reason: string;
    };
}
/** Convert with explicit rate; never silently recompute taxes. */
export declare function convertMoney(input: CurrencyConversionInput, roundingTolerance?: number): CurrencyConversionResult;
/** Balanced journal check: sum of lines ≈ 0 within tolerance. */
export declare function journalBalanced(lines: Array<{
    debit: number;
    credit: number;
}>, tolerance?: number): boolean;
//# sourceMappingURL=currency.d.ts.map