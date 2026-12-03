import type { OdooRecord } from "@shopify-odoo/odoo-client";

/** Odoo→Shopify `write_date` polling. Odoo `write_date` is naive UTC `"YYYY-MM-DD HH:MM:SS"`. */

export const ODOO_WRITE_DATE_CURSOR_KEY = "odooWriteDateCursor" as const;

export interface OdooWriteDateEntity {
  entityType: string; // SyncEntityType
  odooModel: string;
  fields: string[];
  /** SyncSetting.entity key (same as entityType here). */
  settingKey: string;
}

/** Odoo→Shopify capable entities (feature-flagged per shop by SyncSetting direction). Fulfillment has its own poller. */
export const ODOO_WRITE_DATE_ENTITIES: readonly OdooWriteDateEntity[] = [
  { entityType: "product", odooModel: "product.template", settingKey: "product", fields: ["id", "name", "default_code", "barcode", "list_price", "standard_price", "description_sale", "active", "write_date"] },
  { entityType: "customer", odooModel: "res.partner", settingKey: "customer", fields: ["id", "name", "email", "phone", "is_company", "active", "write_date"] },
  { entityType: "inventory", odooModel: "stock.quant", settingKey: "inventory", fields: ["id", "product_id", "location_id", "quantity", "available_quantity", "write_date"] },
] as const;

export function entityForOdooModel(model: string): OdooWriteDateEntity | undefined {
  return ODOO_WRITE_DATE_ENTITIES.find((e) => e.odooModel === model);
}

/** Direction strings that mean Odoo→Shopify. */
export function isOdooToShopifyDirection(direction: string | null | undefined): boolean {
  return direction === "odoo_to_shopify" || direction === "bidirectional" || direction === "both";
}

/** Convert a UTC ISO timestamp to Odoo `"YYYY-MM-DD HH:MM:SS"`. */
export function odooWriteDateSince(sinceIso: string): string {
  const d = new Date(sinceIso);
  if (Number.isNaN(d.getTime())) return sinceIso;
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** newest `write_date` in a batch (Odoo naive UTC string sorts lexicographically). */
export function newestWriteDate(records: OdooRecord[], current: string | null): string | null {
  let last = current;
  for (const r of records) {
    const wd = r["write_date"];
    if (typeof wd === "string" && (last === null || wd > last)) last = wd;
  }
  return last;
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/** Shape a raw Odoo record into the entity handler payload for Odoo→Shopify. */
export function shapeOdooToShopifyPayload(entityType: string, rec: OdooRecord): Record<string, unknown> {
  switch (entityType) {
    case "product":
      return { direction: "odoo_to_shopify", odooTemplate: rec, odooVariants: [] };
    case "customer":
      return { direction: "odoo_to_shopify", odooPartner: rec };
    case "inventory": {
      const productId = Array.isArray(rec["product_id"]) ? toNum(rec["product_id"][0]) : toNum(rec["product_id"]);
      return { direction: "odoo_to_shopify", odooQuant: rec, ...(productId != null ? { odooProductId: productId } : {}) };
    }
    default:
      return { direction: "odoo_to_shopify", record: rec };
  }
}

/** schedule-job entity id for a changed Odoo record. */
export function entityIdForRecord(rec: OdooRecord): string {
  return String(rec["id"] ?? "");
}
