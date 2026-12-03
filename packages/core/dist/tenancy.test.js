import { describe, expect, it } from "vitest";
import { TenantError, assertSameTenant, assertShopId, scopeQuery } from "./tenancy.js";
describe("tenant isolation", () => {
    it("assertShopId rejects empty/missing", () => {
        expect(() => assertShopId("")).toThrow(TenantError);
        expect(() => assertShopId("   ")).toThrow(TenantError);
        expect(() => assertShopId(undefined)).toThrow(TenantError);
        expect(() => assertShopId(123)).toThrow(TenantError);
        expect(assertShopId("a.myshopify.com")).toBe("a.myshopify.com");
    });
    it("scopeQuery injects shopId and blocks conflicting shopId", () => {
        expect(scopeQuery("a", { status: "x" })).toEqual({ status: "x", shopId: "a" });
        expect(() => scopeQuery("a", { shopId: "b" })).toThrow(TenantError);
        expect(scopeQuery("a", { shopId: "a" })).toEqual({ shopId: "a" });
    });
    it("assertSameTenant blocks cross-tenant rows", () => {
        expect(() => assertSameTenant("a", { shopId: "b" })).toThrow(TenantError);
        expect(() => assertSameTenant("a", { shopId: "a" })).not.toThrow();
        expect(() => assertSameTenant("a", null)).toThrow(TenantError);
        expect(() => assertSameTenant("a", {})).toThrow(TenantError);
    });
    it("one shop cannot read another shop's scoped row", () => {
        const rowForB = { shopId: "b.myshopify.com", id: "1" };
        expect(() => assertSameTenant("a.myshopify.com", rowForB)).toThrow(/cross-tenant/);
    });
});
//# sourceMappingURL=tenancy.test.js.map