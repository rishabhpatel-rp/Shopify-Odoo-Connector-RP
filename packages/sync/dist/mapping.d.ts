import type { OdooRecord } from "@shopify-odoo/odoo-client";
export interface ShopifyProductView {
    title: string;
    handle: string;
    vendor: string;
    productType: string;
    status: "ACTIVE" | "ARCHIVED" | "DRAFT";
    sku: string | null;
    price: string;
    currencyCode: string;
    variants: Array<{
        title: string;
        sku: string | null;
        price: string;
        selectedOptions: Array<{
            name: string;
            value: string;
        }>;
    }>;
    odooId: number | null;
    odooModel: "product.template";
}
export interface ShopifyInventoryView {
    inventoryItemSku: string | null;
    locationName: string;
    available: number;
    odooModel: "stock.quant";
    odooWarehouse: string;
}
export interface ShopifyCustomerAddress {
    address1: string | null;
    address2: string | null;
    city: string | null;
    province: string | null;
    zip: string | null;
    countryCode: string | null;
    phone: string | null;
}
export interface ShopifyCustomerView {
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    company: string | null;
    /** Default address (Wave D3.3). */
    address?: ShopifyCustomerAddress | null;
    odooId: number | null;
    odooModel: "res.partner";
}
export interface ShopifyOrderView {
    name: string;
    email: string | null;
    totalPrice: string;
    currencyCode: string;
    lineItems: Array<{
        title: string;
        quantity: number;
        price: string;
        sku: string | null;
    }>;
    customerName: string | null;
    odooId: number | null;
    odooModel: "sale.order";
    financialStatus: string;
    note: string | null;
    /** R6: real totals (string decimal). */
    totalTax?: string;
    totalShipping?: string;
    totalDiscount?: string;
    shippingTitle?: string | null;
    /** R6: shopify tax names for TaxMapping match. */
    taxNames?: string[];
    /** R6: payment gateway for PaymentMapping. */
    gateway?: string | null;
}
export declare function odooProductToShopify(tmpl: OdooRecord, variants?: OdooRecord[], currencyCode?: string): ShopifyProductView;
export declare function odooStockToShopifyInventory(quant: OdooRecord, locationName?: string): ShopifyInventoryView;
export declare function odooPartnerToShopifyCustomer(partner: OdooRecord): ShopifyCustomerView;
export declare function odooOrderToShopifyOrder(order: OdooRecord, lines?: OdooRecord[], currencyCode?: string): ShopifyOrderView;
//# sourceMappingURL=mapping.d.ts.map