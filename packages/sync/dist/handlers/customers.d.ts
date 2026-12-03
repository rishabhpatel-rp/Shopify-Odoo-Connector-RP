import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { type ShopifyCustomerView } from "../mapping.js";
import type { EntitySyncHandler } from "./types.js";
export interface CustomerSyncPayload {
    direction: "odoo_to_shopify" | "shopify_to_odoo";
    odooPartner?: OdooRecord;
    shopifyCustomer?: ShopifyCustomerView;
    shopifyCustomerGid?: string;
    /** Wave D3: create | update | delete */
    operation?: "create" | "update" | "delete";
}
export declare const customerHandler: EntitySyncHandler<CustomerSyncPayload>;
//# sourceMappingURL=customers.d.ts.map