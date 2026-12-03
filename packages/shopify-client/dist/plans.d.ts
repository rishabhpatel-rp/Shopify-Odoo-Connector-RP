/** Shopify Plus / plan gating (§22.7). Persist on Shop.shopifyPlan from shop.plan. */
export interface ShopPlanInfo {
    publicDisplayName?: string | null;
    partnerDevelopment?: boolean | null;
    shopifyPlus?: boolean | null;
}
/** Features that require Shopify Plus (B2B companies, assigned FO extras, etc.). */
export declare const PLUS_FEATURES: readonly ["b2b_companies", "assigned_fulfillment_orders", "company_location_catalogs"];
export type PlusFeature = (typeof PLUS_FEATURES)[number];
export declare function isShopifyPlus(plan: ShopPlanInfo | null | undefined): boolean;
/**
 * Returns true when the feature may run. Non-Plus shops fail closed for Plus-only features.
 */
export declare function requiresPlus(plan: ShopPlanInfo | null | undefined, feature: PlusFeature): boolean;
export declare function plusGateError(feature: PlusFeature): {
    code: "E_PLUS_REQUIRED";
    message: string;
};
//# sourceMappingURL=plans.d.ts.map