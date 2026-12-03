/**
 * Multi-currency helpers (plan §22.5).
 * Default policy: use Shopify order/presentment rate; never invent FX silently.
 */
function pickRate(input) {
    if (input.source.currencyCode === input.targetCurrency)
        return 1;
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
            const _exhaustive = input.policy;
            throw new Error(`E_MAPPING_CURRENCY: unknown policy ${_exhaustive}`);
        }
    }
}
/** Convert with explicit rate; never silently recompute taxes. */
export function convertMoney(input, roundingTolerance = 0.01) {
    const rate = pickRate(input);
    const raw = Number.parseFloat(input.source.amount) * rate;
    if (!Number.isFinite(raw))
        throw new Error("E_MAPPING_CURRENCY: non-finite conversion");
    const rounded = Math.round(raw * 100) / 100;
    const result = {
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
export function journalBalanced(lines, tolerance = 0.01) {
    const debit = lines.reduce((s, l) => s + l.debit, 0);
    const credit = lines.reduce((s, l) => s + l.credit, 0);
    return Math.abs(debit - credit) <= tolerance;
}
//# sourceMappingURL=currency.js.map