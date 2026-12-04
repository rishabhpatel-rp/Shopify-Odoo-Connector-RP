export class TenantError extends Error {
  readonly code = "E_TENANT_ISOLATION";
  constructor(message: string) {
    super(message);
    this.name = "TenantError";
  }
}

const SHOP_ID_KEY = "shopId";

export interface ShopScoped {
  shopId: string;
}

export function assertShopId(shopId: unknown): string {
  if (typeof shopId !== "string" || shopId.trim() === "") {
    throw new TenantError("E_TENANT_ISOLATION: shopId required (multi-tenant; rule 0.3)");
  }
  return shopId;
}

export function assertSameTenant(expectedShopId: string, row: unknown): void {
  const shopId = assertShopId(expectedShopId);
  if (!row || typeof row !== "object") throw new TenantError("E_TENANT_ISOLATION: row missing");
  const actual = (row as Record<string, unknown>)[SHOP_ID_KEY];
  if (actual !== shopId) {
    throw new TenantError(`E_TENANT_ISOLATION: cross-tenant access blocked (shopId mismatch)`);
  }
}

export function scopeQuery<T extends Record<string, unknown>>(shopId: string, query: T): T & { shopId: string } {
  const id = assertShopId(shopId);
  const incoming = (query as Record<string, unknown>)[SHOP_ID_KEY];
  if (incoming !== undefined && incoming !== id) {
    throw new TenantError("E_TENANT_ISOLATION: query shopId conflicts with scope");
  }
  return { ...query, shopId: id };
}

export type TenantScopedRepo<T> = {
  findMany(shopId: string, where?: Partial<T>): Promise<Array<T & ShopScoped>>;
  findFirst(shopId: string, where?: Partial<T>): Promise<(T & ShopScoped) | null>;
  create(shopId: string, data: Omit<T, "shopId">): Promise<T & ShopScoped>;
  update(shopId: string, id: string, data: Partial<T>): Promise<T & ShopScoped>;
  delete(shopId: string, id: string): Promise<void>;
};
