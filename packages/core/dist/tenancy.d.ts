export declare class TenantError extends Error {
    readonly code = "E_TENANT_ISOLATION";
    constructor(message: string);
}
export interface ShopScoped {
    shopId: string;
}
export declare function assertShopId(shopId: unknown): string;
export declare function assertSameTenant(expectedShopId: string, row: unknown): void;
export declare function scopeQuery<T extends Record<string, unknown>>(shopId: string, query: T): T & {
    shopId: string;
};
export type TenantScopedRepo<T> = {
    findMany(shopId: string, where?: Partial<T>): Promise<Array<T & ShopScoped>>;
    findFirst(shopId: string, where?: Partial<T>): Promise<(T & ShopScoped) | null>;
    create(shopId: string, data: Omit<T, "shopId">): Promise<T & ShopScoped>;
    update(shopId: string, id: string, data: Partial<T>): Promise<T & ShopScoped>;
    delete(shopId: string, id: string): Promise<void>;
};
//# sourceMappingURL=tenancy.d.ts.map