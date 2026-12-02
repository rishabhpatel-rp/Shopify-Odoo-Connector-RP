import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { enqueueSyncWebhook } from "../webhooks.runtime.server";
import { entityTypeForTopic } from "@shopify-odoo/sync";

/**
 * W7 + W0: verified Shopify webhook → sync queue.
 * `authenticate.webhook` verifies HMAC on raw body + app secret. We then dedupe/enqueue.
 * Returns 200 fast; async worker dispatches to entity handlers (W1-W6). Unknown topics → 200 no-op.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload, webhookId } = await authenticate.webhook(request);
  const rawTopic = String(topic);

  if (entityTypeForTopic(rawTopic)) {
    await enqueueSyncWebhook({
      shopId: shop,
      topic: rawTopic,
      payload: (payload ?? {}) as Record<string, unknown>,
      webhookId: String(webhookId ?? `${rawTopic}:${shop}:${Date.now()}`),
    });
  }
  return new Response(null, { status: 200 });
};
