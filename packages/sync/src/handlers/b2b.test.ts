import { describe, expect, it } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
import { b2bHandler } from "./b2b.js";

describe("b2bHandler", () => {
  it("rejects non-Plus shops", async () => {
    const ctx = mockHandlerContext({
      settings: { ...DEFAULT_SYNC_SETTINGS, b2b: { ...DEFAULT_SYNC_SETTINGS.b2b, enabled: true } },
    });
    const result = await b2bHandler.handle(ctx, {
      direction: "shopify_to_odoo",
      companyGid: "gid://shopify/Company/1",
      name: "Acme",
      shopPlan: { shopifyPlus: false },
    });
    expect(result.ok).toBe(false);
    expect(result.errors?.[0]).toMatch(/E_PLUS_REQUIRED/);
  });

  it("dry-run on Plus", async () => {
    const ctx = mockHandlerContext({
      dryRun: true,
      settings: { ...DEFAULT_SYNC_SETTINGS, b2b: { ...DEFAULT_SYNC_SETTINGS.b2b, enabled: true } },
    });
    const result = await b2bHandler.handle(ctx, {
      direction: "shopify_to_odoo",
      companyGid: "gid://shopify/Company/1",
      name: "Acme",
      shopPlan: { shopifyPlus: true },
    });
    expect(result.ok).toBe(true);
    expect(result.writesApplied).toBe(0);
  });
});
