import type { EntitySyncHandler } from "./types.js";
export interface AbandonedCheckoutSyncPayload {
    direction: "shopify_to_odoo";
    checkoutToken: string;
    email?: string | null;
    recoveryUrl?: string | null;
    totalPrice?: string;
    currencyCode?: string;
    lineTitles?: string[];
    marketingConsent?: boolean;
    converted?: boolean;
}
export declare const crmHandler: EntitySyncHandler<AbandonedCheckoutSyncPayload>;
//# sourceMappingURL=crm.d.ts.map