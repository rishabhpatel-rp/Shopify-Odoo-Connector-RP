import type { PrismaClient } from "@prisma/client";
import { handlePrivacyWebhook, type PrivacyHooks, type PrivacyTopic } from "@shopify-odoo/sync";

/**
 * Phase 11 — real privacy + uninstall hooks (not noop stubs).
 * PII-minimizing: we store no raw customer PII; we scrub webhook raw bodies + payloads and delete links.
 * Multi-tenant: every delete is scoped by shopId. Idempotent: already-redacted data never throws.
 */

const CUSTOMER_ENTITY = "customer";

function customerKeys(shopId: string, customerId: string | null): string[] {
  if (!customerId) return [];
  const bare = customerId.replace(/^gid:\/\/shopify\/Customer\//, "");
  return [`gid://shopify/Customer/${bare}`, bare, `${shopId}::${bare}`];
}

export function dbPrivacyHooks(db: PrismaClient): PrivacyHooks {
  return {
    // customers/data_request: record request; no raw PII stored, so nothing else to return. Idempotent.
    onCustomerDataRequest: async (ctx, customerId) => {
      const keys = customerKeys(ctx.shopId, customerId);
      await db.privacyRequest.create({
        data: { shopId: ctx.shopId, topic: "customers/data_request", customerId: customerId ?? null, status: "received", note: keys.length ? "no raw PII stored; link/hash metadata only" : "no customer id provided" },
      });
    },

    // customers/redact: delete/redact stored customer data for this shop. Never throws on already-redacted.
    onCustomerRedact: async (ctx, customerId) => {
      const shopId = ctx.shopId;
      const keys = customerKeys(shopId, customerId);
      await db.privacyRequest.create({ data: { shopId, topic: "customers/redact", customerId: customerId ?? null, status: "received" } });

      // remove customer entity links (both gid + numeric forms)
      await db.entityLink.deleteMany({ where: { shopId, entityType: CUSTOMER_ENTITY, ...(keys.length ? { shopifyId: { in: keys } } : {}) } });

      // delete customer-scoped sync jobs + logs
      if (keys.length) {
        await db.syncJob.deleteMany({ where: { shopId, entityType: CUSTOMER_ENTITY, entityId: { in: keys } } });
        await db.syncLog.deleteMany({ where: { shopId, entity: CUSTOMER_ENTITY, entityId: { in: keys } } });
        // scrub raw webhook bodies that mention this customer
        const events = await db.webhookEvent.findMany({ where: { shopId, rawBody: { contains: keys[keys.length - 1] ?? customerId ?? "" } } });
        for (const e of events) await db.webhookEvent.deleteMany({ where: { shopId, scopedDedupeKey: e.scopedDedupeKey } });
      }

      await db.privacyRequest.updateMany({ where: { shopId, topic: "customers/redact", customerId: customerId ?? null, status: "received" }, data: { status: "completed" } });
    },

    // shop/redact: delete ALL data for this shop (48h after uninstall).
    onShopRedact: async (ctx) => {
      await redactShop(db, ctx.shopId);
    },

    // app/uninstalled: full cleanup incl webhook removal + credential deletion (see app route for webhook removal).
    onAppUninstalled: async (ctx) => {
      await deleteCredentials(db, ctx.shopId);
      await db.session.deleteMany({ where: { shop: ctx.shopId } });
      await db.shop.updateMany({ where: { shopId: ctx.shopId }, data: { uninstalledAt: new Date(), accessTokenEnc: null } });
    },
  };
}

/** delete all shop-scoped rows across every table. */
export async function redactShop(db: PrismaClient, shopId: string): Promise<void> {
  // order: children first where FKs exist; all shopId-scoped.
  await db.syncLog.deleteMany({ where: { shopId } });
  await db.syncJob.deleteMany({ where: { shopId } });
  await db.entityLink.deleteMany({ where: { shopId } });
  await db.webhookEvent.deleteMany({ where: { shopId } });
  await db.syncSetting.deleteMany({ where: { shopId } });
  await db.taxMapping.deleteMany({ where: { shopId } });
  await db.paymentMapping.deleteMany({ where: { shopId } });
  await db.shippingMapping.deleteMany({ where: { shopId } });
  await db.locationMapping.deleteMany({ where: { shopId } });
  await db.journalMapping.deleteMany({ where: { shopId } });
  await db.pricelistMapping.deleteMany({ where: { shopId } });
  await db.ruleSet.deleteMany({ where: { shopId } });
  await db.matchCandidate.deleteMany({ where: { shopId } });
  await db.conflictRecord.deleteMany({ where: { shopId } });
  await db.auditRun.deleteMany({ where: { shopId } });
  await db.importRun.deleteMany({ where: { shopId } });
  await db.alert.deleteMany({ where: { shopId } });
  await db.apiKey.deleteMany({ where: { shopId } });
  await db.privacyRequest.deleteMany({ where: { shopId } });
  await db.odooConnection.deleteMany({ where: { shopId } }); // encrypted credentials
  await db.session.deleteMany({ where: { shop: shopId } });
  await db.workerHeartbeat.deleteMany({ where: { shopId } }).catch(() => {});
  await db.shop.deleteMany({ where: { shopId } }).catch(() => {});
}

/** remove encrypted Odoo credentials + bridge secrets. */
export async function deleteCredentials(db: PrismaClient, shopId: string): Promise<void> {
  await db.odooConnection.deleteMany({ where: { shopId } });
}

/** convenience for routes. */
export async function dispatchPrivacy(db: PrismaClient, ctx: { shopId: string; topic: PrivacyTopic | "app/uninstalled"; rawBody: string; receivedAt: string }, topic: PrivacyTopic | "app/uninstalled") {
  return handlePrivacyWebhook({ ...ctx, topic }, dbPrivacyHooks(db));
}

/** validate a redaction target shopId. */
export function requireShop(shopId: string | null | undefined): string {
  if (!shopId || !shopId.trim()) throw new Error("E_PRIVACY_NO_SHOP");
  return shopId.trim();
}
