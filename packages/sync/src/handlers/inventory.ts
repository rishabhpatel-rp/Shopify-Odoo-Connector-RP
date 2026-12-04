import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { odooStockToShopifyInventory, type ShopifyInventoryView } from "../mapping.js";
import type { EntitySyncHandler, HandlerContext, HandlerPlannedWrite, HandlerResult, OdooSyncPort } from "./types.js";
import { INVENTORY_SET_QUANTITIES_MUTATION, inventorySetQuantitiesInput } from "../operations.js";

export interface InventorySyncPayload {
  direction: "odoo_to_shopify" | "shopify_to_odoo";
  odooQuant?: OdooRecord;
  locationName?: string;
  shopifyLevel?: ShopifyInventoryView;
  inventoryItemGid?: string;
  locationGid?: string;
}

/**
 * Shopify inventorySetQuantities / inventoryAdjustQuantities compare field for idempotency.
 * Validated shopify-dev 2026-10: compare-and-swap field is `changeFromQuantity`; mutation `@idempotent`.
 */
export const INVENTORY_COMPARE_GUARD_FIELD = "changeFromQuantity" as const;

export function mapOdooQuantToShopifyAdjust(
  quant: OdooRecord,
  locationName: string,
  quantityField: "available_quantity" | "quantity",
): { available: number; locationName: string; compareAt: number } {
  const view = odooStockToShopifyInventory(quant, locationName);
  const raw =
    quantityField === "available_quantity"
      ? quant["available_quantity"] ?? quant["quantity"]
      : quant["quantity"];
  const qty = typeof raw === "number" ? raw : Number(raw);
  const compareAt = Number.isFinite(qty) ? qty : view.available;
  return { available: view.available, locationName: view.locationName, compareAt };
}

function planInventoryWrites(payload: InventorySyncPayload): HandlerPlannedWrite[] {
  const planned: HandlerPlannedWrite[] = [];
  if (payload.direction === "odoo_to_shopify" && payload.odooQuant) {
    planned.push({
      system: "shopify",
      action: "inventorySetQuantities",
      model: "InventoryLevel",
      summary: `Set quantities with ${INVENTORY_COMPARE_GUARD_FIELD} guard`,
    });
  }
  if (payload.direction === "shopify_to_odoo" && payload.shopifyLevel) {
    planned.push({
      system: "odoo",
      action: "write",
      model: "stock.quant",
      summary: `Update quant available=${String(payload.shopifyLevel.available)} @ ${payload.shopifyLevel.locationName}`,
    });
  }
  return planned;
}

/** R7: resolve Shopify location GID via LocationMapping when not provided. */
export function resolveLocationGid(ctx: HandlerContext, payload: InventorySyncPayload): string | undefined {
  if (payload.locationGid) return payload.locationGid;
  const maps = ctx.mappings?.location ?? [];
  // Odoo location/warehouse match → prefer enabled mapping; fall back to any enabled.
  const enabled = maps.filter((m) => m.enabled);
  const odooLocId =
    typeof payload.odooQuant?.["location_id"] === "number"
      ? (payload.odooQuant["location_id"] as number)
      : Array.isArray(payload.odooQuant?.["location_id"]) && typeof payload.odooQuant?.["location_id"]?.[0] === "number"
        ? (payload.odooQuant["location_id"][0] as number)
        : undefined;
  const byOdoo = enabled.find((m) => m.odooWarehouseId === odooLocId);
  const picked = byOdoo ?? enabled[0];
  return picked?.shopifyLocationId;
}

/** R7: Odoo warehouse → stock location id for shopify→odoo writes. */
export async function resolveOdooStockLocationId(ctx: HandlerContext, payload: InventorySyncPayload): Promise<number | null> {
  const maps = ctx.mappings?.location ?? [];
  const shopifyId = payload.locationGid ?? payload.shopifyLevel?.locationName;
  const m = maps.find((x) => x.enabled && (x.shopifyLocationId === shopifyId)) ?? maps.find((x) => x.enabled);
  const warehouseId = m?.odooWarehouseId;
  if (typeof warehouseId !== "number") return null;
  const wh = (await ctx.odoo.searchRead("stock.warehouse", [["id", "=", warehouseId]], ["lot_stock_id"], 1))[0];
  const lot = wh?.["lot_stock_id"];
  if (typeof lot === "number") return lot;
  if (Array.isArray(lot) && typeof lot[0] === "number") return lot[0];
  return null;
}

export const inventoryHandler: EntitySyncHandler<InventorySyncPayload> = {
  entityType: "inventory",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.inventory;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "inventory",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "inventory sync disabled",
      };
    }

    if (payload.direction === "shopify_to_odoo" && !settings.reverseSync) {
      return {
        ok: true,
        entityType: "inventory",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "reverse inventory sync disabled",
      };
    }

    const planned = planInventoryWrites(payload);
    if (planned.length === 0) {
      return {
        ok: false,
        entityType: "inventory",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Missing odooQuant or shopifyLevel for direction"],
      };
    }

    if (ctx.dryRun) {
      return {
        ok: true,
        entityType: "inventory",
        dryRun: true,
        writesPlanned: planned,
        writesApplied: 0,
      };
    }

    let writesApplied = 0;
    if (payload.direction === "odoo_to_shopify" && payload.odooQuant) {
      const mapped = mapOdooQuantToShopifyAdjust(
        payload.odooQuant,
        payload.locationName ?? "Main Warehouse",
        settings.quantityField,
      );
      // R7: inventoryItemId + locationId; locationGid via payload or LocationMapping. Honest guard.
      const locationGid = resolveLocationGid(ctx, payload);
      if (!payload.inventoryItemGid || !locationGid) {
        throw new Error("E_MAPPING_LOCATION_MISSING: inventoryItemGid + locationGid (or LocationMapping) required for inventorySetQuantities");
      }
      const input = inventorySetQuantitiesInput({
        inventoryItemId: payload.inventoryItemGid,
        locationId: locationGid,
        quantity: mapped.available,
        changeFromQuantity: mapped.compareAt,
        referenceDocumentUri: `logistics://odoo/${payload.locationName ?? "warehouse"}`,
      });
      const idempotencyKey = `${ctx.shopId}:inventory:${payload.inventoryItemGid}:${locationGid}:${mapped.available}:${mapped.compareAt}`;
      const result = await ctx.shopify.graphql<{ inventorySetQuantities?: { userErrors?: { message: string }[] } }>(
        INVENTORY_SET_QUANTITIES_MUTATION,
        { input, idempotencyKey },
      );
      const errs = result.data?.inventorySetQuantities?.userErrors ?? [];
      if (errs.length > 0) throw new Error(`inventorySetQuantities userErrors: ${errs.map((e) => e.message).join("; ")}`);
      writesApplied += 1;
    }
    if (payload.direction === "shopify_to_odoo" && payload.shopifyLevel) {
      // R7: write stock.quant.quantity at the mapped Odoo location; no silent no-op.
      const locationId = await resolveOdooStockLocationId(ctx, payload);
      if (locationId == null) throw new Error("E_MAPPING_LOCATION_MISSING: no Odoo warehouse mapped (LocationMapping)");
      // Wave D2 (B11): target ONE quant; domain includes product_id + location_id; never location-only / all-quants.
      const productId = await resolveOdooProductId(ctx.odoo, payload);
      if (productId == null) throw new Error("E_MAPPING_*: no Odoo product for inventory_item; cannot adjust safely");
      const quantRows = await ctx.odoo.searchRead("stock.quant", [["product_id", "=", productId], ["location_id", "=", locationId]], ["id"], 1);
      const quantId = quantRows[0]?.["id"];
      if (typeof quantId !== "number") throw new Error("E_MAPPING_LOCATION_MISSING: no stock.quant for product_id+location_id");
      await ctx.odoo.write("stock.quant", [quantId], { quantity: payload.shopifyLevel.available });
      writesApplied += 1;
    }

    return {
      ok: true,
      entityType: "inventory",
      dryRun: false,
      writesPlanned: planned,
      writesApplied,
    };
  },
};

/** Wave D2: inventory_item → Odoo product.template/product id via SKU/EntityLink. */
async function resolveOdooProductId(odoo: OdooSyncPort, payload: InventorySyncPayload): Promise<number | null> {
  const explicit = (payload as { odooProductId?: number }).odooProductId; if (typeof explicit === "number") return explicit;
  const sku = payload.shopifyLevel?.inventoryItemSku ?? null; if (!sku) return null;
  const r = await odoo.searchRead("product.product", [["default_code", "=", sku]], ["id"], 1); const id = r[0]?.["id"]; return typeof id === "number" ? id : null;
}
