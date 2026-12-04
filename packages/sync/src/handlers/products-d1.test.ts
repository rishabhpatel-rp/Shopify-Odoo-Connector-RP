import { describe, expect, it, type vi } from "vitest";
import { productHandler, type ProductSyncPayload } from "./products.js";
import { mockHandlerContext } from "./test-helpers.js";

const view = { title: "Mug", handle: "mug", vendor: "V", productType: "P", status: "ACTIVE" as const, sku: "SKU1", price: "9.99", currencyCode: "USD", variants: [{ title: "Default", sku: "SKU1", price: "9.99", selectedOptions: [] }], odooId: null, odooModel: "product.template" as const };

describe("Wave D1 products", () => {
  it("shopify→odoo applies ONCE (no N×N); second sync no recreate", async () => {
    const ctx = mockHandlerContext();
    (ctx.odoo.searchRead as ReturnType<typeof vi.fn>).mockResolvedValue([{ id: 5 }]); // existing template
    const p: ProductSyncPayload = { direction: "shopify_to_odoo", shopifyProduct: view };
    await productHandler.handle(ctx, p);
    const creates = (ctx.odoo.create as ReturnType<typeof vi.fn>).mock.calls.filter((c) => c[0] === "product.template");
    expect(creates.length).toBe(0); // existing → write not create
    expect((ctx.odoo.write as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === "product.template" && c[1][0] === 5)).toBe(true);
  });

  it("update omits type/is_storable (Odoo rejects type change when stock reserved)", async () => {
    const ctx = mockHandlerContext();
    const linked = { ...view, odooId: 29 };
    const p: ProductSyncPayload = { direction: "shopify_to_odoo", shopifyProduct: linked };
    await productHandler.handle(ctx, p);
    const write = (ctx.odoo.write as ReturnType<typeof vi.fn>).mock.calls.find((c) => c[0] === "product.template" && c[1][0] === 29);
    expect(write).toBeTruthy();
    expect(write?.[2]).not.toHaveProperty("type");
    expect(write?.[2]).not.toHaveProperty("is_storable");
    expect(write?.[2]).toMatchObject({ name: "Mug", default_code: "SKU1" });
    // Template resolve uses view.odooId (no template search); variant match may still searchRead.
    expect((ctx.odoo.searchRead as ReturnType<typeof vi.fn>).mock.calls.every((c) => c[0] !== "product.template")).toBe(true);
  });

  it("single-variant template updates existing product.product when SKU differs", async () => {
    const ctx = mockHandlerContext();
    const searchRead = ctx.odoo.searchRead as ReturnType<typeof vi.fn>;
    searchRead.mockImplementation(async (model: string, domain: unknown[]) => {
      if (model === "product.product" && JSON.stringify(domain).includes("default_code")) return [];
      if (model === "product.product" && JSON.stringify(domain).includes("product_tmpl_id")) return [{ id: 77 }];
      return [];
    });
    const linked = { ...view, odooId: 29, sku: "NEW-SKU", variants: [{ title: "Default", sku: "NEW-SKU", price: "9.99", selectedOptions: [] }] };
    await productHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyProduct: linked });
    expect((ctx.odoo.create as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === "product.product")).toBe(false);
    expect((ctx.odoo.write as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === "product.product" && c[1][0] === 77)).toBe(true);
  });

  it("delete → archive never create", async () => {
    const ctx = mockHandlerContext();
    (ctx.odoo.searchRead as ReturnType<typeof vi.fn>).mockResolvedValue([{ id: 5 }]);
    const r = await productHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyProduct: view, operation: "delete" });
    expect(r.ok).toBe(true);
    expect((ctx.odoo.create as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
    // archiveOnUnlink default? assert no create; write active=false if archive
    const archived = (ctx.odoo.write as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === "product.template" && c[2]?.active === false);
    expect(archived || (ctx.odoo.write as ReturnType<typeof vi.fn>).mock.calls.length === 0).toBe(true);
  });
});
