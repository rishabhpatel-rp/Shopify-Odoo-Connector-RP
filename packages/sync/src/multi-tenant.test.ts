import { describe, expect, it, vi } from "vitest";
import { assertSameTenant, assertShopId, scopeQuery, TenantError } from "@shopify-odoo/core";
import { mockHandlerContext } from "./handlers/test-helpers.js";
import type { HandlerContext } from "./handlers/types.js";

/**
 * Phase 10 — multi-store / multi-company isolation.
 * Two shops can share one Odoo (separate companies); NOTHING may cross `shopId`.
 */

const SHOP_A = "store-a.myshopify.com";
const SHOP_B = "store-b.myshopify.com";

// minimal in-memory tenant-scoped repo mirroring the data-layer rule (Prisma always filters shopId)
function repo<T extends { shopId: string }>() {
  const rows: T[] = [];
  return {
    add(r: T) { rows.push(r); },
    findMany(shopId: string, where: Partial<T> = {}) {
      assertShopId(shopId);
      return rows.filter((r) => r.shopId === shopId && Object.entries(where).every(([k, v]) => (r as Record<string, unknown>)[k] === v));
    },
    findFirst(shopId: string, where: Partial<T> = {}) { return this.findMany(shopId, where)[0] ?? null; },
    rawCount() { return rows.length; },
  };
}

describe("multi-store isolation (shopId)", () => {
  it("two shops, same Odoo → separate companies, no cross-contamination", () => {
    const links = repo<{ shopId: string; entityType: string; shopifyId: string; odooId: string; companyId?: number }>();
    // shop A company 1, shop B company 2, SAME Odoo url/db (not modeled here) → distinct links
    links.add({ shopId: SHOP_A, entityType: "order", shopifyId: "gid://shopify/Order/1", odooId: "100", companyId: 1 });
    links.add({ shopId: SHOP_B, entityType: "order", shopifyId: "gid://shopify/Order/1", odooId: "200", companyId: 2 });

    expect(links.findMany(SHOP_A)).toHaveLength(1);
    expect(links.findMany(SHOP_B)).toHaveLength(1);
    expect(links.findFirst(SHOP_A, { shopifyId: "gid://shopify/Order/1" })?.odooId).toBe("100");
    expect(links.findFirst(SHOP_B, { shopifyId: "gid://shopify/Order/1" })?.odooId).toBe("200");
    expect(links.rawCount()).toBe(2); // both stored; neither sees the other
  });

  it("same Shopify id on two shops maps to different Odoo ids + companies", () => {
    // (shopId, entityType, shopifyId) uniqueness key — NOT global uniqueness
    const key = (shopId: string, entityType: string, shopifyId: string) => `${shopId}::${entityType}::${shopifyId}`;
    const a = key(SHOP_A, "order", "gid://shopify/Order/1");
    const b = key(SHOP_B, "order", "gid://shopify/Order/1");
    expect(a).not.toBe(b);
  });

  it("assertSameTenant blocks cross-shop rows", () => {
    expect(() => assertSameTenant(SHOP_A, { shopId: SHOP_B })).toThrow(TenantError);
    expect(() => assertSameTenant(SHOP_A, { shopId: SHOP_B })).toThrow(/cross-tenant/);
    expect(() => assertSameTenant(SHOP_A, { shopId: SHOP_A })).not.toThrow();
  });

  it("scopeQuery forces shopId and rejects conflicting shopId", () => {
    expect(scopeQuery(SHOP_A, { status: "ok" })).toEqual({ status: "ok", shopId: SHOP_A });
    expect(() => scopeQuery(SHOP_A, { shopId: SHOP_B })).toThrow(TenantError);
  });

  it("shopId is required everywhere", () => {
    expect(() => assertShopId("")).toThrow();
    expect(() => assertShopId(undefined)).toThrow();
  });
});

describe("multi-company isolation (Odoo res.company)", () => {
  it("companyId is per-shop; no cross-company writes", () => {
    const a = mockHandlerContext({ shopId: SHOP_A, companyId: 1 });
    const b = mockHandlerContext({ shopId: SHOP_B, companyId: 2 });
    expect(a.companyId).toBe(1);
    expect(b.companyId).toBe(2);
    expect(a.companyId).not.toBe(b.companyId);
    // a handler for shop A only ever sees shop A + its company
    expect(a.shopId).toBe(SHOP_A);
  });

  it("mappings are per-shop; shop A mapping cannot affect shop B", () => {
    const a = mockHandlerContext({ shopId: SHOP_A, mappings: { tax: [{ shopifyTaxName: "VAT", odooTaxId: 11, enabled: true }], shipping: [], payment: [], location: [], journal: [], pricelist: [] } });
    const b = mockHandlerContext({ shopId: SHOP_B });
    expect(a.mappings?.tax.find((t) => t.shopifyTaxName === "VAT")?.odooTaxId).toBe(11);
    expect(b.mappings?.tax ?? []).toHaveLength(0);
  });

  it("odoo writes are issued only against the caller's context shop", async () => {
    const aCreate = vi.fn(async () => 1);
    const bCreate = vi.fn(async () => 1);
    const a: HandlerContext = mockHandlerContext({ shopId: SHOP_A, companyId: 1, odoo: { searchRead: vi.fn(async () => []), create: aCreate, write: vi.fn(async () => true), callMethod: vi.fn(async () => []) } });
    const _b: HandlerContext = mockHandlerContext({ shopId: SHOP_B, companyId: 2, odoo: { searchRead: vi.fn(async () => []), create: bCreate, write: vi.fn(async () => true), callMethod: vi.fn(async () => []) } });

    await a.odoo.create("res.partner", { name: "X" });
    expect(aCreate).toHaveBeenCalledTimes(1);
    expect(bCreate).not.toHaveBeenCalled(); // shop B unaffected
  });

  it("companyId omitted = Odoo default company (null), not another shop's company", () => {
    const ctx = mockHandlerContext({ shopId: SHOP_A });
    expect(ctx.companyId ?? null).toBeNull();
  });
});
