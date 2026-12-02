import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  handlePrivacyWebhook,
  noopPrivacyHooks,
  type PrivacyTopic,
} from "@shopify-odoo/sync";

const PRIVACY = new Set<string>(["customers/data_request", "customers/redact", "shop/redact"]);

/**
 * Mandatory compliance webhooks (public apps). authenticate.webhook verifies HMAC.
 * Stubs return 200; full deletion Phase 11 (§22.15.2).
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const rawBody = await request.clone().text();
  const { shop, topic } = await authenticate.webhook(request);

  const normalized = String(topic).toLowerCase().replace(/_/g, "/");
  // authenticate.webhook may return CUSTOMERS_DATA_REQUEST style enums
  const slashTopic = normalized.includes("/")
    ? normalized
    : normalized.replace("customersdatarequest", "customers/data_request")
        .replace("customersredact", "customers/redact")
        .replace("shopredact", "shop/redact");

  let privacyTopic: PrivacyTopic | null = null;
  if (PRIVACY.has(slashTopic)) privacyTopic = slashTopic as PrivacyTopic;
  else if (String(topic) === "CUSTOMERS_DATA_REQUEST") privacyTopic = "customers/data_request";
  else if (String(topic) === "CUSTOMERS_REDACT") privacyTopic = "customers/redact";
  else if (String(topic) === "SHOP_REDACT") privacyTopic = "shop/redact";

  if (privacyTopic) {
    await handlePrivacyWebhook(
      {
        shopId: shop,
        topic: privacyTopic,
        rawBody,
        receivedAt: new Date().toISOString(),
      },
      noopPrivacyHooks(),
    );
  }

  return new Response();
};
