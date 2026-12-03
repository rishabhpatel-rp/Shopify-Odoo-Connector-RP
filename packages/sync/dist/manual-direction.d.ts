/**
 * Direction for manual / retry / sync-now jobs from EntityLink rows.
 * Orders are Shopify→Odoo only (MVP). Fulfillment is Odoo→Shopify.
 * Products/customers/inventory prefer Shopify→Odoo when a Shopify GID exists.
 */
export declare function manualDirectionForEntity(entityType: string): "shopify_to_odoo" | "odoo_to_shopify";
//# sourceMappingURL=manual-direction.d.ts.map