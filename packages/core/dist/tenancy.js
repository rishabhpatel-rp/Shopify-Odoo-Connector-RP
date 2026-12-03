export class TenantError extends Error {
    code = "E_TENANT_ISOLATION";
    constructor(message) {
        super(message);
        this.name = "TenantError";
    }
}
const SHOP_ID_KEY = "shopId";
export function assertShopId(shopId) {
    if (typeof shopId !== "string" || shopId.trim() === "") {
        throw new TenantError("E_TENANT_ISOLATION: shopId required (multi-tenant; rule 0.3)");
    }
    return shopId;
}
export function assertSameTenant(expectedShopId, row) {
    const shopId = assertShopId(expectedShopId);
    if (!row || typeof row !== "object")
        throw new TenantError("E_TENANT_ISOLATION: row missing");
    const actual = row[SHOP_ID_KEY];
    if (actual !== shopId) {
        throw new TenantError(`E_TENANT_ISOLATION: cross-tenant access blocked (shopId mismatch)`);
    }
}
export function scopeQuery(shopId, query) {
    const id = assertShopId(shopId);
    const incoming = query[SHOP_ID_KEY];
    if (incoming !== undefined && incoming !== id) {
        throw new TenantError("E_TENANT_ISOLATION: query shopId conflicts with scope");
    }
    return { ...query, shopId: id };
}
//# sourceMappingURL=tenancy.js.map