import { SYNC_WEBHOOK_TOPICS, WebhookManager } from "@shopify-odoo/sync";

/** W7 + §22.4. App-specific webhooks in shopify.app.toml are auto-maintained by Shopify;
 *  this service provides manual re-registration + diff/repair for scope changes, logged. */
export const WEBHOOK_RECEIVER_PATH = "/webhooks/sync";

export interface AdminGraphQL {
  graphql(query: string, options?: { variables?: Record<string, unknown> }): Promise<Response>;
}

export const WEBHOOK_SUBSCRIPTIONS_QUERY = `query WebhookSubscriptions { webhookSubscriptions(first: 250) { edges { node { id topic uri } } } }`;
export const WEBHOOK_CREATE = `mutation webhookSubscriptionCreate($topic: WebhookSubscriptionTopic!, $webhookSubscription: WebhookSubscriptionInput!) { webhookSubscriptionCreate(topic: $topic, webhookSubscription: $webhookSubscription) { webhookSubscription { id } userErrors { field message } } }`;
export const WEBHOOK_UPDATE = `mutation webhookSubscriptionUpdate($id: ID!, $webhookSubscription: WebhookSubscriptionInput!) { webhookSubscriptionUpdate(id: $id, webhookSubscription: $webhookSubscription) { webhookSubscription { id } userErrors { field message } } }`;
export const WEBHOOK_DELETE = `mutation webhookSubscriptionDelete($id: ID!) { webhookSubscriptionDelete(id: $id) { userErrors { field message } } }`;

export function canonicalSyncWebhooks(appUrl: string): Array<{ topic: string; callbackUrl: string }> {
  const cb = appUrl.replace(/\/$/, "") + WEBHOOK_RECEIVER_PATH;
  return SYNC_WEBHOOK_TOPICS.map((topic) => ({ topic, callbackUrl: cb }));
}

/** Diff current vs desired and apply create/update/delete. Shopify `topic` enum = slash→upper snake. */
export async function syncWebhookSubscriptions(admin: AdminGraphQL, appUrl: string): Promise<unknown[]> {
  const desired = canonicalSyncWebhooks(appUrl);
  const mgr = new WebhookManager("2026-10");
  for (const d of desired) mgr.setCanonical(d.topic, d.callbackUrl, "2026-10");

  const res = await admin.graphql(WEBHOOK_SUBSCRIPTIONS_QUERY);
  const json = (await res.json()) as { data?: { webhookSubscriptions?: { edges?: Array<{ node?: { id: string; topic: string; uri?: string } }> } } };
  const current = (json.data?.webhookSubscriptions?.edges ?? []).map((e) => e.node!).filter(Boolean)
    .map((n) => ({ id: n.id, topic: shopifyTopicToSlash(n.topic), callbackUrl: n.uri ?? "" }));

  const changes = mgr.diff(current);
  for (const ch of changes) {
    if (ch.action === "create") {
      await admin.graphql(WEBHOOK_CREATE, { variables: { topic: slashToShopifyTopic(ch.subscription.topic), webhookSubscription: { callbackUrl: ch.subscription.callbackUrl, format: "JSON" } } });
    } else if (ch.action === "update") {
      await admin.graphql(WEBHOOK_UPDATE, { variables: { id: ch.id, webhookSubscription: { callbackUrl: ch.subscription.callbackUrl, format: "JSON" } } });
    } else {
      await admin.graphql(WEBHOOK_DELETE, { variables: { id: ch.id } });
    }
  }
  return changes;
}

function shopifyTopicToSlash(t: string): string {
  const k = t.toUpperCase();
  return SYNC_WEBHOOK_TOPICS.find((x) => slashToShopifyTopic(x) === k) ?? t.toLowerCase().replace(/_/g, "/");
}
function slashToShopifyTopic(t: string): string { return t.toUpperCase().replace(/\//g, "_"); }
