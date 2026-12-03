import { type ShopPlanInfo } from "@shopify-odoo/shopify-client";
import type { EntitySyncHandler } from "./types.js";
/** Shopify B2B company location (CompanyLocation.shippingAddress; verified Admin 2026-10). */
export interface B2BCompanyLocation {
    id?: string | null;
    name?: string | null;
    address1?: string | null;
    address2?: string | null;
    city?: string | null;
    province?: string | null;
    zip?: string | null;
    /** ISO-3166-1 alpha-2 country code (Shopify `country`); resolved to Odoo `res.country`. */
    country?: string | null;
}
export interface B2BCompanySyncPayload {
    direction: "shopify_to_odoo";
    companyGid: string;
    name: string;
    externalId?: string | null;
    /** Shopify company locations to sync as child partners (not bare res.partner only). */
    locations?: B2BCompanyLocation[];
    /** From Shop.shopifyPlan / shop.plan — required for Plus gate. */
    shopPlan?: ShopPlanInfo | null;
}
export declare const b2bHandler: EntitySyncHandler<B2BCompanySyncPayload>;
/** Validated Admin API 2026-10 query string (companies + locations). */
export declare function companiesQuery(): string;
//# sourceMappingURL=b2b.d.ts.map