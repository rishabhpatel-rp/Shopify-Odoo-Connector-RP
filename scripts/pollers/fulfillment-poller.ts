import { fileURLToPath } from "node:url";
import { connect, decryptOdooCredentials } from "@shopify-odoo/odoo-client";
import { filterFulfillableFulfillmentOrders, fulfillmentJobFromPicking, orderRefFromPicking } from "@shopify-odoo/sync";
import prisma from "../../app/app/db.server.js";
import { unauthenticated } from "../../app/app/shopify.server.js";

const appDir = new URL("../../app/app/", import.meta.url).pathname;

const PICKING_FIELDS = ["id", "name", "state", "origin", "sale_id", "carrier_tracking_ref", "carrier_id", "write_date"] as const;
const DEFAULT_CURSOR_MS = 24 * 60 * 60 * 1000;
const FULFILLMENT_ORDERS_QUERY = `#graphql
  query OrderFulfillmentOrders($id: ID!) {
    order(id: $id) { id name fulfillmentOrders(first: 25) { nodes { id status } } }
  }`;

export interface FulfillmentPollResult {
  shops: number;
  pickingsSeen: number;
  enqueued: number;
  skippedNoOrderLink: number;
  skippedNoFulfillmentOrder: number;
  errors: string[];
}

function saleOrderId(picking: Record<string, unknown>): string | null {
  const sale = picking["sale_id"];
  if (Array.isArray(sale) && typeof sale[0] === "number") return String(sale[0]);
  if (typeof sale === "number") return String(sale);
  return null;
}

async function shopifyFulfillmentOrderGids(shopId: string, orderGid: string): Promise<string[]> {
  const { admin } = await unauthenticated.admin(shopId);
  const res = await admin.graphql(FULFILLMENT_ORDERS_QUERY, { variables: { id: orderGid } });
  const json = (await res.json()) as { data?: { order?: { fulfillmentOrders?: { nodes?: Array<{ id: string; status: string }> } } } };
  const nodes = json.data?.order?.fulfillmentOrders?.nodes ?? [];
  return filterFulfillableFulfillmentOrders(nodes.map((n) => ({ id: n.id, status: n.status }))).map((n) => n.id);
}

/**
 * Wave C2 / Batch 2: scan Odoo `stock.picking` `state=done` since per-shop cursor,
 * map picking → Shopify order (EntityLink / origin / sale_id), keep only real,
 * still-fulfillable Shopify fulfillment orders, and enqueue `source=schedule`
 * `entityType=fulfillment` jobs. Cursor persisted in SyncSetting.options.fulfillmentCursor.
 * One shop failing does not abort the others. NOT called at import time.
 */
export async function runFulfillmentPollOnce(): Promise<FulfillmentPollResult> {
  const { enqueueSyncJob } = await import(appDir + "persistence.server.js");
  const result: FulfillmentPollResult = { shops: 0, pickingsSeen: 0, enqueued: 0, skippedNoOrderLink: 0, skippedNoFulfillmentOrder: 0, errors: [] };

  const connections = await prisma.odooConnection.findMany({ where: { status: "ok" } });
  for (const conn of connections) {
    const shopId = conn.shopId;
    result.shops += 1;
    try {
      const setting = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId, entity: "fulfillment" } } });
      const options = (setting?.options && typeof setting.options === "object" && !Array.isArray(setting.options) ? setting.options : {}) as Record<string, unknown>;
      if (setting && setting.enabled === false) continue;
      const cursor =
        typeof options["fulfillmentCursor"] === "string"
          ? (options["fulfillmentCursor"] as string)
          : new Date(Date.now() - DEFAULT_CURSOR_MS).toISOString().slice(0, 19).replace("T", " ");

      const creds = decryptOdooCredentials({ shopId, url: conn.url, db: conn.db, username: conn.username, apiKeyEnc: conn.apiKeyEnc });
      const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });

      const pickings = await transport.searchRead("stock.picking", {
        domain: [["state", "=", "done"], ["write_date", ">=", cursor]],
        fields: [...PICKING_FIELDS],
        limit: 100,
      });
      let lastWriteDate = cursor;
      for (const picking of pickings) {
        result.pickingsSeen += 1;
        if (typeof picking["write_date"] === "string" && picking["write_date"] > lastWriteDate) lastWriteDate = picking["write_date"];
        const pickingId = picking["id"];
        if (pickingId === undefined || pickingId === null) continue;

        // Map picking → Shopify order via EntityLink(odooId) / origin / sale_id. No fake GID.
        const saleId = saleOrderId(picking);
        const link =
          (saleId != null
            ? await prisma.entityLink.findFirst({ where: { shopId, entityType: "order", odooModel: "sale.order", odooId: saleId } })
            : null) ??
          (saleId != null
            ? await prisma.entityLink.findFirst({ where: { shopId, entityType: "order", odooId: saleId } })
            : null) ??
          (await findOrderLinkByRef(shopId, orderRefFromPicking(picking)));
        const orderGid = link?.shopifyGid ?? link?.shopifyId ?? null;
        if (!orderGid) {
          result.skippedNoOrderLink += 1;
          continue;
        }

        let fulfillmentOrderGids: string[];
        try {
          fulfillmentOrderGids = await shopifyFulfillmentOrderGids(shopId, orderGid);
        } catch (err) {
          result.errors.push(`shop ${shopId} order ${orderGid}: ${err instanceof Error ? err.message : String(err)}`);
          continue;
        }
        if (fulfillmentOrderGids.length === 0) {
          result.skippedNoFulfillmentOrder += 1;
          continue; // no real FO; refuse fake GID
        }

        const plan = fulfillmentJobFromPicking(picking, { shopId, shopifyOrderGid: orderGid, fulfillmentOrderGids });
        await enqueueSyncJob({
          shopId,
          entityType: "fulfillment",
          entityId: String(pickingId),
          direction: "odoo_to_shopify",
          source: "schedule",
          operation: "upsert",
          payload: {
            direction: "odoo_to_shopify",
            odooPicking: picking,
            shopifyOrderGid: orderGid,
            fulfillmentOrderGids,
            trackingNumber: plan.trackingNumber,
            carrierName: plan.carrierName,
          },
          idempotencyKey: `fulfillment-poller:${shopId}:${String(pickingId)}:${String(picking["write_date"] ?? "")}`,
        });
        result.enqueued += 1;
      }

      await prisma.syncSetting.upsert({
        where: { shopId_entity: { shopId, entity: "fulfillment" } },
        create: { shopId, entity: "fulfillment", enabled: setting?.enabled ?? true, direction: setting?.direction ?? "odoo_to_shopify", schedule: setting?.schedule ?? "realtime", options: { ...options, fulfillmentCursor: lastWriteDate } },
        update: { options: { ...options, fulfillmentCursor: lastWriteDate } },
      });
    } catch (err) {
      result.errors.push(`shop ${shopId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return result;
}

async function findOrderLinkByRef(shopId: string, orderRef: string | null) {
  if (!orderRef) return null;
  const ref = orderRef.trim();
  if (ref.length === 0) return null;
  // Odoo sale.order.name → our stored order name isn't a GID; match orders by Odoo id string first, then by origin refs we stored.
  const byOdooName = await prisma.entityLink.findFirst({ where: { shopId, entityType: "order", odooId: ref } });
  if (byOdooName) return byOdooName;
  return prisma.entityLink.findFirst({ where: { shopId, entityType: "order", shopifyGid: ref } });
}

/** CLI entrypoint (npm make poll-fulfillment). */
async function main(): Promise<void> {
  const result = await runFulfillmentPollOnce();
  console.log(JSON.stringify({ ok: result.errors.length === 0, ...result }, null, 2));
  if (result.errors.length > 0) process.exitCode = 1;
}

// Only run when executed directly, NOT when imported by the worker scheduler.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  void main();
}
