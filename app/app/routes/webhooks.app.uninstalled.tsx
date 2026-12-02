import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { handlePrivacyWebhook, noopPrivacyHooks } from "@shopify-odoo/sync";

/** app/uninstalled — HMAC verified by authenticate.webhook; session cleanup; full wipe Phase 11. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  await handlePrivacyWebhook(
    {
      shopId: shop,
      topic: "app/uninstalled",
      rawBody: "",
      receivedAt: new Date().toISOString(),
    },
    {
      ...noopPrivacyHooks(),
      onAppUninstalled: async () => {
        // Session rows are shop-scoped (Shopify session storage), not Shop.shopId domain table.
        if (session) {
          await db.session.deleteMany({ where: { shop } });
        }
      },
    },
  );

  void topic;
  return new Response();
};
