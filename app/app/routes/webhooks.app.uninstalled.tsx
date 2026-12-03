import type { ActionFunctionArgs } from "react-router";
import { authenticate, unauthenticated } from "../shopify.server";
import db from "../db.server";
import { handlePrivacyWebhook } from "@shopify-odoo/sync";
import { dbPrivacyHooks } from "../privacy.server";

const WEBHOOK_SUBSCRIPTIONS_QUERY = `query { webhookSubscriptions(first: 100) { nodes { id } } }`;
// validated against Admin GraphQL 2026-10 via shopify-dev MCP
const WEBHOOK_SUBSCRIPTION_DELETE = `mutation WebhookSubscriptionDelete($id: ID!) { webhookSubscriptionDelete(id: $id) { userErrors { field message } deletedWebhookSubscriptionId } }`;

/** app/uninstalled — HMAC verified; FULL cleanup: webhook removal + credential deletion + session wipe (Phase 11). */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticate.webhook(request);

  // best-effort webhook removal for any app-created (non-TOML) subscriptions; token may already be revoked.
  await removeShopifyWebhooks(shop);

  await handlePrivacyWebhook(
    { shopId: shop, topic: "app/uninstalled", rawBody: "", receivedAt: new Date().toISOString() },
    dbPrivacyHooks(db),
  );

  return new Response();
};

async function removeShopifyWebhooks(shopId: string): Promise<void> {
  try {
    const { admin } = await unauthenticated.admin(shopId);
    const listRes = await admin.graphql(WEBHOOK_SUBSCRIPTIONS_QUERY);
    const list = (await listRes.json()) as { data?: { webhookSubscriptions?: { nodes?: Array<{ id: string }> } } };
    const nodes = list.data?.webhookSubscriptions?.nodes ?? [];
    for (const n of nodes) {
      try {
        await admin.graphql(WEBHOOK_SUBSCRIPTION_DELETE, { variables: { id: n.id } });
      } catch { /* per-subscription best-effort */ }
    }
  } catch {
    // on uninstall the access token is often already revoked; TOML subscriptions are removed by Shopify.
  }
}
