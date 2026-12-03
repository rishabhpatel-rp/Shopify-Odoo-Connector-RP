import { vi } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
export function mockHandlerContext(overrides) {
    const odoo = {
        searchRead: vi.fn(async () => []),
        create: vi.fn(async () => 1),
        write: vi.fn(async () => true),
        callMethod: vi.fn(async () => []),
    };
    const shopify = {
        graphql: vi.fn(async () => ({ data: undefined, userErrors: [] })),
    };
    return {
        shopId: "shop_test",
        dryRun: false,
        settings: DEFAULT_SYNC_SETTINGS,
        odoo,
        shopify,
        log: vi.fn(),
        ...overrides,
    };
}
//# sourceMappingURL=test-helpers.js.map