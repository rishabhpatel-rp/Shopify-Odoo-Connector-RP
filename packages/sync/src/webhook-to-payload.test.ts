import { describe, expect, it } from "vitest";
import { adaptWebhookPayload, shopifyProductViewFromWebhook, shopifyCustomerViewFromWebhook } from "./webhook-to-payload.js";
import type { ProductSyncPayload } from "./handlers/products.js";
import type { CustomerSyncPayload } from "./handlers/customers.js";

describe("webhook→handler payload adapters (W1/W2/W3)", () => {
  it("products → shopify_to_odoo ProductSyncPayload", () => {
    const raw = { id: 5, admin_graphql_api_id: "gid://shopify/Product/5", title: "T", handle: "t", vendor: "V", product_type: "P", status: "active", variants: [{ title: "Default", sku: "S", price: "9.99", option1: "Red" }], options: [{ name: "Color" }] };
    const p = adaptWebhookPayload("product", raw) as ProductSyncPayload;
    expect(p.direction).toBe("shopify_to_odoo");
    expect(p.shopifyProduct!.title).toBe("T");
    expect(p.shopifyProduct!.status).toBe("ACTIVE");
    expect(p.shopifyProduct!.variants[0]!.selectedOptions).toEqual([{ name: "Color", value: "Red" }]);
    expect(p.shopifyProductGid).toBe("gid://shopify/Product/5");
  });

  it("status mapping active/draft/archived", () => {
    expect(shopifyProductViewFromWebhook({ status: "draft" }).status).toBe("DRAFT");
    expect(shopifyProductViewFromWebhook({ status: "archived" }).status).toBe("ARCHIVED");
    expect(shopifyProductViewFromWebhook({ status: "active" }).status).toBe("ACTIVE");
  });

  it("customers → shopify_to_odoo CustomerSyncPayload", () => {
    const p = adaptWebhookPayload("customer", { id: 9, first_name: "A", last_name: "B", email: "a@b.com", phone: "1", default_address: { company: "Co" } }) as CustomerSyncPayload;
    expect(p.direction).toBe("shopify_to_odoo");
    expect(p.shopifyCustomer!.firstName).toBe("A");
    expect(p.shopifyCustomer!.email).toBe("a@b.com");
    expect(p.shopifyCustomer!.company).toBe("Co");
    expect(p.shopifyCustomerGid).toBe("gid://shopify/Customer/9");
    void shopifyCustomerViewFromWebhook;
  });

  it("unknown entity passthrough", () => {
    expect(adaptWebhookPayload("fulfillment", { x: 1 })).toEqual({ x: 1 });
  });
});
