/**
 * Wave E5 B2B (Plus-gated): read Shopify companies + locations (read_companies; shop must have B2B/Plus)
 * and enqueue `b2b_company` schedule jobs → Odoo res.partner company + child location partners.
 * No-op on non-Plus shops (requiresPlus). NOT a bare res.partner-only sync.
 */
import { requiresPlus, type ShopPlanInfo } from "@shopify-odoo/shopify-client";
import { companiesQuery, type B2BCompanyLocation, type B2BCompanySyncPayload } from "@shopify-odoo/sync";
import prisma from "../../app/app/db.server.js";
import { unauthenticated } from "../../app/app/shopify.server.js";

const appDir = new URL("../../app/app/", import.meta.url).pathname;

interface CompanyNode {
  id: string;
  name: string;
  externalId?: string | null;
  locations?: { nodes?: Array<{ id: string; name?: string | null; shippingAddress?: (B2BCompanyLocation & { country?: string | null }) | null }> };
}

async function main(): Promise<void> {
  const { enqueueSyncJob } = await import(appDir + "persistence.server.js");

  const connections = await prisma.odooConnection.findMany({ where: { status: "ok" } });
  const stamp = Date.now();
  let enqueued = 0;

  for (const conn of connections) {
    const shopId = conn.shopId;
    const setting = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId, entity: "b2b" } } });
    if (setting && setting.enabled === false) continue;

    const { admin } = await unauthenticated.admin(shopId);

    // Shop plan for Plus gate (persisted on Shop.shopifyPlan; read live here).
    const shopRes = await admin.graphql(`#graphql\nquery ShopPlan { shop { plan { publicDisplayName partnerDevelopment shopifyPlus } } }`);
    const shopJson = (await shopRes.json()) as { data?: { shop?: { plan?: ShopPlanInfo } } };
    const shopPlan = shopJson.data?.shop?.plan ?? null;

    // requiresPlus — non-Plus shops cannot read companies; fail closed.
    if (!requiresPlus(shopPlan, "b2b_companies")) {
      console.log(JSON.stringify({ level: "info", shopId, message: "b2b skipped: requires Shopify Plus (requiresPlus)" }));
      continue;
    }

    const res = await admin.graphql(companiesQuery(), { variables: { first: 250 } });
    const json = (await res.json()) as { data?: { companies?: { nodes?: CompanyNode[] } } };
    const companies = json.data?.companies?.nodes ?? [];

    for (const c of companies) {
      const locations: B2BCompanyLocation[] = (c.locations?.nodes ?? []).map((l) => ({
        id: l.id,
        name: l.name ?? null,
        address1: l.shippingAddress?.address1 ?? null,
        address2: l.shippingAddress?.address2 ?? null,
        city: l.shippingAddress?.city ?? null,
        province: l.shippingAddress?.province ?? null,
        zip: l.shippingAddress?.zip ?? null,
        country: l.shippingAddress?.country ?? null,
      }));
      const payload: B2BCompanySyncPayload = {
        direction: "shopify_to_odoo",
        companyGid: c.id,
        name: c.name,
        externalId: c.externalId ?? null,
        locations,
        shopPlan,
      };
      await enqueueSyncJob({
        shopId,
        entityType: "b2b_company",
        entityId: c.id,
        direction: "shopify_to_odoo",
        source: "schedule",
        payload: payload as unknown as Record<string, unknown>,
        operation: "upsert",
        idempotencyKey: `b2b:${shopId}:${c.id}:${stamp}`,
      });
      enqueued += 1;
    }
  }

  console.log(JSON.stringify({ level: "info", message: "b2b scheduled", enqueued }));
}

main().catch((err) => {
  console.error(JSON.stringify({ level: "error", message: "b2b poller failed", error: err instanceof Error ? err.message : String(err) }));
  process.exitCode = 1;
});
