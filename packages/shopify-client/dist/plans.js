/** Shopify Plus / plan gating (§22.7). Persist on Shop.shopifyPlan from shop.plan. */
/** Features that require Shopify Plus (B2B companies, assigned FO extras, etc.). */
export const PLUS_FEATURES = [
    "b2b_companies",
    "assigned_fulfillment_orders",
    "company_location_catalogs",
];
export function isShopifyPlus(plan) {
    return plan?.shopifyPlus === true;
}
/**
 * Returns true when the feature may run. Non-Plus shops fail closed for Plus-only features.
 */
export function requiresPlus(plan, feature) {
    if (!PLUS_FEATURES.includes(feature))
        return true;
    return isShopifyPlus(plan);
}
export function plusGateError(feature) {
    return {
        code: "E_PLUS_REQUIRED",
        message: `${feature} requires Shopify Plus.`,
    };
}
//# sourceMappingURL=plans.js.map