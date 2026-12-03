/**
 * Direction for manual / retry / sync-now jobs from EntityLink rows.
 * Orders are Shopify→Odoo only (MVP). Fulfillment is Odoo→Shopify.
 * Products/customers/inventory prefer Shopify→Odoo when a Shopify GID exists.
 */
export function manualDirectionForEntity(entityType) {
    switch (entityType) {
        case "fulfillment":
            return "odoo_to_shopify";
        case "order":
        case "refund":
        case "product":
        case "customer":
        case "inventory":
        case "payout":
        case "metafield":
        case "metaobject":
        case "b2b_company":
        case "lot":
        case "crm_lead":
        default:
            return "shopify_to_odoo";
    }
}
//# sourceMappingURL=manual-direction.js.map