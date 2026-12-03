import type { OdooTransport } from "@shopify-odoo/odoo-client";
import type { OdooSyncPort, ShopifySyncPort } from "./handlers/types.js";
/** Adapt a connected OdooTransport to the handler `OdooSyncPort`. */
export declare function odooSyncPortFromTransport(transport: OdooTransport, odooMajorVersion?: number, companyId?: number | null): OdooSyncPort;
/** Admin GraphQL client shape from @shopify/shopify-app-react-router `authenticate.admin`. */
export interface ShopifyAdminLike {
    graphql(query: string, options?: {
        variables?: Record<string, unknown>;
    }): Promise<Response>;
}
/** Adapt a Shopify admin GraphQL client to handler `ShopifySyncPort`. */
export declare function shopifySyncPortFromAdmin(admin: ShopifyAdminLike): ShopifySyncPort;
//# sourceMappingURL=ports.d.ts.map