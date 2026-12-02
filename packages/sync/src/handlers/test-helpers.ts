import { vi } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import type { HandlerContext, OdooSyncPort, ShopifySyncPort } from "./types.js";

export function mockHandlerContext(overrides?: Partial<HandlerContext>): HandlerContext {
  const odoo: OdooSyncPort = {
    searchRead: vi.fn(async () => []),
    create: vi.fn(async () => 1),
    write: vi.fn(async () => true),
    callMethod: vi.fn(async () => []),
  };
  const shopify: ShopifySyncPort = {
    graphql: vi.fn(async () => ({ data: undefined, userErrors: [] })) as ShopifySyncPort["graphql"],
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