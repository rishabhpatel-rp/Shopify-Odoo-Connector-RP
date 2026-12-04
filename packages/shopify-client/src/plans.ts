/** Shopify Plus / plan gating (§22.7). Persist on Shop.shopifyPlan from shop.plan. */

export interface ShopPlanInfo {
  publicDisplayName?: string | null;
  partnerDevelopment?: boolean | null;
  shopifyPlus?: boolean | null;
}

/** Features that require Shopify Plus (B2B companies, assigned FO extras, etc.). */
export const PLUS_FEATURES = [
  "b2b_companies",
  "assigned_fulfillment_orders",
  "company_location_catalogs",
] as const;

export type PlusFeature = (typeof PLUS_FEATURES)[number];

export function isShopifyPlus(plan: ShopPlanInfo | null | undefined): boolean {
  return plan?.shopifyPlus === true;
}

/**
 * Returns true when the feature may run. Non-Plus shops fail closed for Plus-only features.
 */
export function requiresPlus(plan: ShopPlanInfo | null | undefined, feature: PlusFeature): boolean {
  if (!PLUS_FEATURES.includes(feature)) return true;
  return isShopifyPlus(plan);
}

export function plusGateError(feature: PlusFeature): { code: "E_PLUS_REQUIRED"; message: string } {
  return {
    code: "E_PLUS_REQUIRED",
    message: `${feature} requires Shopify Plus.`,
  };
}
