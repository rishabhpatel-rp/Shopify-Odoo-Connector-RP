import prisma from "./db.server";
import type { BridgeReplayStore } from "@shopify-odoo/sync";

/** Durable replay protection for companion-bridge signed push, backed by `WebhookEvent`. */
export class PrismaBridgeReplayStore implements BridgeReplayStore {
  async seen(nonceKey: string): Promise<boolean> {
    const found = await prisma.webhookEvent.findUnique({ where: { scopedDedupeKey: `bridge:${nonceKey}` } });
    return found !== null;
  }
  async remember(nonceKey: string, _ttlMs: number): Promise<void> {
    const [shopId, nonce] = splitKey(nonceKey);
    try {
      await prisma.webhookEvent.create({
        data: { scopedDedupeKey: `bridge:${nonceKey}`, shopId, topic: "bridge", webhookId: nonce, rawBody: "" },
      });
    } catch {
      // unique violation = concurrent duplicate; treat as already-seen (replay protection)
    }
  }
}

function splitKey(nonceKey: string): [string, string] {
  const idx = nonceKey.indexOf(":");
  if (idx === -1) return [nonceKey, ""];
  return [nonceKey.slice(0, idx), nonceKey.slice(idx + 1)];
}
