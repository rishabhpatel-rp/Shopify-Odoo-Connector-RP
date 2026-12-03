import prisma from "./db.server";
import { AlertDispatcher, WebhookAlertSender, SlackWebhookSender, EmailAlertSender, NoopAlertSender, type AlertEvent, type AlertRule, type AlertStore } from "@shopify-odoo/sync";

/** Prisma-backed AlertStore. Tenant-scoped; shopId=null rules are global defaults. */
export class PrismaAlertStore implements AlertStore {
  async listRules(shopId: string): Promise<AlertRule[]> {
    const rows = await prisma.alert.findMany({ where: { enabled: true, OR: [{ shopId }, { shopId: null }] } });
    return rows.map((r) => ({
      id: r.id,
      shopId: r.shopId ?? null,
      channel: (r.channel as AlertRule["channel"]) ?? "noop",
      target: r.target,
      rules: (r.rules ?? {}) as AlertRule["rules"],
      enabled: r.enabled,
    }));
  }
}

let dispatcher: AlertDispatcher | null = null;

export function getAlertDispatcher(): AlertDispatcher {
  if (dispatcher) return dispatcher;
  dispatcher = new AlertDispatcher(new PrismaAlertStore(), {
    webhook: new WebhookAlertSender(),
    slack: new SlackWebhookSender(),
    email: new EmailAlertSender(), // BLOCKED-HUMAN: no SMTP/provider; records intent, doesn't send
    noop: new NoopAlertSender(),
  });
  return dispatcher;
}

/** Best-effort emit; never throws into the sync path. Never carries secrets/PII. */
export async function emitAlert(event: AlertEvent): Promise<void> {
  try {
    await getAlertDispatcher().emit(event);
  } catch (err) {
    // alerting must not break sync
    console.error(JSON.stringify({ level: "error", message: "alert emit failed", shopId: event.shopId, error: err instanceof Error ? err.message : String(err) }));
  }
}

/** Wired helper for sync-job failure (Phase 9 alerts wiring). */
export async function emitSyncFailureAlert(input: { shopId: string; entityType: string; entityId: string; jobId?: string; error: string; deadLetter?: boolean }): Promise<void> {
  await emitAlert({
    shopId: input.shopId,
    type: input.deadLetter ? "sync.dead_letter" : "sync.failed",
    severity: input.deadLetter ? "critical" : "warning",
    message: `sync ${input.entityType} ${input.entityId} failed: ${input.error.slice(0, 300)}`,
    entity: input.entityType,
    entityId: input.entityId,
    jobId: input.jobId,
    at: new Date().toISOString(),
  });
}
