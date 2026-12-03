import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { handlePrivacyWebhook, type PrivacyTopic } from "@shopify-odoo/sync";
import { dbPrivacyHooks } from "../privacy.server";

const PRIVACY = new Set<string>(["customers/data_request", "customers/redact", "shop/redact"]);

/**
 * Mandatory compliance webhooks (public apps). authenticate.webhook verifies HMAC on raw body.
 * Phase 11: real persistence + redaction/cleanup (not noop). Return 200 so Shopify marks delivery.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const rawBody = await request.clone().text();
  const { shop, topic } = await authenticate.webhook(request);

  const normalized = String(topic).toLowerCase().replace(/_/g, "/");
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
      { shopId: shop, topic: privacyTopic, rawBody, receivedAt: new Date().toISOString() },
      dbPrivacyHooks(db),
    );
  }

  return new Response();
};
