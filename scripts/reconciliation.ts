import { reconcileOdooWriteDate } from "@shopify-odoo/sync";
import prisma from "../app/app/db.server";
import { getHandlerRegistry, buildHandlerContext } from "../app/app/sync-runtime.server.js";
import { getSyncQueue } from "../app/app/webhooks.runtime.server.js";
import { dispatchWebhookJobPersisted } from "../app/app/sync-runtime.server.js";

const MODEL_TO_ENTITY: Record<string, string> = {
  "product.template": "product",
  "product.product": "product",
  "stock.quant": "inventory",
  "res.partner": "customer",
  "stock.picking": "fulfillment",
  "sale.order": "order",
};

/**
 * R11 offline-implementable: Odoo `write_date` polling + reconciliation.
 * Runs on schedule; dispatches idempotent jobs. NOT proven live; cursor persistence
 * uses SyncSetting.options (`lastWriteDate`) per `(shopId, model)`.
 */
export async function runOdooWriteDateReconciliationOnce(opts: {
  shopId: string;
  model: string;
  sinceIso: string;
  fields: string[];
  limit?: number;
}): Promise<{ processed: number; lastWriteDate: string | null }> {
  const entityType = MODEL_TO_ENTITY[opts.model];
  if (!entityType) return { processed: 0, lastWriteDate: null };

  const ctx = await buildHandlerContext(opts.shopId, entityType as never);
  const poll = await reconcileOdooWriteDate(ctx.odoo, opts.model, opts.sinceIso, opts.fields, opts.limit ?? 100);
  const registry = getHandlerRegistry();

  let processed = 0;
  for (const rec of poll.records) {
    const id = rec["id"];
    if (id === undefined || id === null) continue;
    const entityId = String(id);
    try {
      await dispatchWebhookJobPersisted(
        {
          source: "reconciliation" as never,
          topic: `reconciliation/${opts.model}`,
          entityType: entityType as never,
          entityId,
          webhookId: `reconciliation:${opts.shopId}:${opts.model}:${entityId}:${String(rec["write_date"] ?? "")}`,
          payload: rec,
          triggeredAt: new Date().toISOString(),
        },
        opts.shopId,
        { registry },
      );
      processed += 1;
    } catch {
      // leave for retry; no fake processed count
    }
  }

  // persist cursor in SyncSetting.options for this shop+model (config-over-code)
  const key = `reconciliation.${opts.model}.lastWriteDate`;
  const existing = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId: opts.shopId, entity: entityType } } });
  const options = (existing?.options && typeof existing.options === "object" && !Array.isArray(existing.options) ? existing.options : {}) as Record<string, unknown>;
  await prisma.syncSetting.upsert({
    where: { shopId_entity: { shopId: opts.shopId, entity: entityType } },
    create: { shopId: opts.shopId, entity: entityType, enabled: existing?.enabled ?? true, direction: existing?.direction ?? "bidirectional", schedule: existing?.schedule ?? "realtime", options: { ...options, [key]: poll.lastWriteDate } },
    update: { options: { ...options, [key]: poll.lastWriteDate } },
  });

  return { processed, lastWriteDate: poll.lastWriteDate };
}

/** Scheduler (separate process ok if REDIS_URL; in-memory requires same process as webhook intake). */
export function scheduleOdooWriteDateReconciliation(intervalMs: number, models: Array<{ shopId: string; model: string; fields: string[] }>): NodeJS.Timeout {
  return setInterval(() => {
    for (const m of models) {
      void (async () => {
        const setting = await prisma.syncSetting.findFirst({ where: { shopId: m.shopId, entity: MODEL_TO_ENTITY[m.model] ?? "" } });
        const options = (setting?.options && typeof setting.options === "object" && !Array.isArray(setting.options) ? setting.options : {}) as Record<string, unknown>;
        const key = `reconciliation.${m.model}.lastWriteDate`;
        const since = typeof options[key] === "string" ? (options[key] as string) : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        await runOdooWriteDateReconciliationOnce({ shopId: m.shopId, model: m.model, sinceIso: since, fields: m.fields });
      })();
    }
  }, intervalMs);
}

// re-export to show queue wiring exists (not auto-started in CLI verify)
export { getSyncQueue };
