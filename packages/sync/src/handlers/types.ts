import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { ConnectorSyncSettings } from "../settings.js";

export type SyncEntityType =
  | "product"
  | "inventory"
  | "customer"
  | "order"
  | "fulfillment"
  | "refund"
  | "payout"
  | "metafield"
  | "metaobject"
  | "b2b_company"
  | "lot"
  | "crm_lead";

export interface HandlerPlannedWrite {
  system: "shopify" | "odoo";
  action: string;
  model?: string;
  summary: string;
}

export interface HandlerResult {
  ok: boolean;
  entityType: SyncEntityType;
  dryRun: boolean;
  writesPlanned: HandlerPlannedWrite[];
  writesApplied: number;
  skipped?: boolean;
  skipReason?: string;
  ownershipHash?: string;
  errors?: string[];
}

export interface OdooSyncPort {
  searchRead(model: string, domain: unknown[], fields: string[], limit?: number): Promise<OdooRecord[]>;
  create(model: string, values: OdooRecord, kwargs?: Record<string, unknown>): Promise<number>;
  write(model: string, ids: number[], values: OdooRecord): Promise<boolean>;
  /** call a model method (e.g. sale.order.action_confirm, account.move.action_post). */
  callMethod?(model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>): Promise<unknown>;
}

export interface ShopifySyncPort {
  graphql<T = Record<string, unknown>>(
    query: string,
    variables?: Record<string, unknown>,
  ): Promise<{ data: T | undefined; userErrors: Array<{ message: string }> }>;
}

/** Per-shop mapping rows (R6/R7; plain data, no DB). */
export interface SyncMappings {
  tax: Array<{ shopifyTaxName: string; odooTaxId: number; enabled: boolean }>;
  shipping: Array<{ shopifyShippingHandle: string; odooCarrierId: number; enabled: boolean }>;
  payment: Array<{ gateway: string; odooJournalId: number; enabled: boolean }>;
  location: Array<{ shopifyLocationId: string; odooWarehouseId: number; enabled: boolean }>;
}

export const EMPTY_SYNC_MAPPINGS: SyncMappings = { tax: [], shipping: [], payment: [], location: [] };

export interface HandlerContext {
  shopId: string;
  dryRun: boolean;
  settings: ConnectorSyncSettings;
  odoo: OdooSyncPort;
  shopify: ShopifySyncPort;
  log: (level: "debug" | "info" | "warn" | "error", message: string, meta?: Record<string, unknown>) => void;
  /** R6/R7 per-shop mappings; optional for tests/back-compat. */
  mappings?: SyncMappings;
}

/** Entity-level handler (Phase 4–7); distinct from hash-based `SyncHandler` in `sync-types.ts`. */
export interface EntitySyncHandler<TPayload = unknown> {
  readonly entityType: SyncEntityType;
  handle(ctx: HandlerContext, payload: TPayload): Promise<HandlerResult>;
}
