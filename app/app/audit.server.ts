import { unauthenticated } from "./shopify.server";
import prisma from "./db.server";
import { resolveOdooStoredConnection } from "./sync-runtime.server";
import { connect, decryptOdooCredentials } from "@shopify-odoo/odoo-client";

export interface AuditFinding {
  type: string;
  entity?: string;
  message: string;
  severity: "error" | "warning" | "info";
}

const SHOPIFY_PRODUCTS_QUERY = `#graphql
query AuditProducts($cursor: String) {
  products(first: 100, after: $cursor) {
    pageInfo { hasNextPage endCursor }
    nodes { id title handle status variants(first: 100) { nodes { sku } } }
  }
}`;

interface ShopifyProductNode {
  id: string;
  title: string;
  handle: string;
  status: string;
  variants: { nodes: Array<{ sku: string | null }> };
}

function countDupes(values: string[]): Array<{ value: string; count: number }> {
  const counts = new Map<string, number>();
  for (const v of values) {
    const k = v.trim().toLowerCase();
    if (!k) continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, c]) => c > 1).map(([value, count]) => ({ value, count }));
}

/**
 * Wave A4.3 / §8 X11: real read-only first-sync audit. Reads Shopify + Odoo, never writes sync data.
 * Findings persisted to AuditRun.findings; summary counts persisted to AuditRun.summary.
 */
export async function runAudit(shopId: string, runId: string): Promise<void> {
  const run = await prisma.auditRun.findFirst({ where: { id: runId, shopId } });
  if (!run) return;
  if (run.status === "cancelled") return; // cancel running audit
  await prisma.auditRun.update({ where: { id: runId }, data: { status: "running" } });

  const findings: AuditFinding[] = [];
  try {
    const stored = await resolveOdooStoredConnection(shopId);
    if (!stored) throw new Error("E_ODOO_CONFIG: no Odoo connection");
    const creds = decryptOdooCredentials(stored);
    const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });
    const { admin } = await unauthenticated.admin(shopId);

    // ---- Shopify products (paginated) ----
    const shopifyProducts: ShopifyProductNode[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 50; page++) {
      const res = await admin.graphql(SHOPIFY_PRODUCTS_QUERY, { variables: { cursor } });
      const json = (await res.json()) as { data?: { products?: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ShopifyProductNode[] } } };
      const conn = json.data?.products;
      if (!conn) break;
      shopifyProducts.push(...conn.nodes);
      if (!conn.pageInfo.hasNextPage) break;
      cursor = conn.pageInfo.endCursor;
      // re-check cancellation between pages
      const cur = await prisma.auditRun.findUnique({ where: { id: runId }, select: { status: true } });
      if (cur?.status === "cancelled") return;
    }

    // ---- Odoo products + partners ----
    const odooProducts = await transport.searchRead("product.template", { domain: [], fields: ["id", "name", "default_code"], limit: 5000 });
    const partnerCount = await transport.searchCount("res.partner", []);

    // ---- SKU duplicate checks ----
    const shopifySkus: string[] = [];
    for (const p of shopifyProducts) for (const v of p.variants.nodes) if (v.sku) shopifySkus.push(v.sku);
    for (const d of countDupes(shopifySkus)) findings.push({ type: "sku_duplicate_shopify", entity: "product", severity: "warning", message: `Shopify SKU "${d.value}" appears ${d.count} times.` });
    const odooSkus = odooProducts.map((p) => (typeof p["default_code"] === "string" ? (p["default_code"] as string) : "")).filter(Boolean);
    for (const d of countDupes(odooSkus)) findings.push({ type: "sku_duplicate_odoo", entity: "product", severity: "warning", message: `Odoo default_code "${d.value}" appears ${d.count} times.` });

    // cross-system SKU coverage
    const odooSkuSet = new Set(odooSkus.map((s) => s.toLowerCase()));
    const shopifySkuSet = new Set(shopifySkus.map((s) => s.toLowerCase()));
    for (const sku of shopifySkuSet) if (!odooSkuSet.has(sku)) findings.push({ type: "sku_unmatched_shopify", entity: "product", severity: "info", message: `Shopify SKU "${sku}" has no matching Odoo default_code.` });
    for (const sku of odooSkuSet) if (!shopifySkuSet.has(sku)) findings.push({ type: "sku_unmatched_odoo", entity: "product", severity: "info", message: `Odoo default_code "${sku}" has no matching Shopify SKU.` });

    // ---- mapping gaps: Shopify products without an EntityLink ----
    const links = await prisma.entityLink.findMany({ where: { shopId, entityType: "product" }, select: { shopifyId: true } });
    const linkedGids = new Set(links.map((l) => l.shopifyId));
    let unlinked = 0;
    for (const p of shopifyProducts) {
      if (!linkedGids.has(p.id)) { unlinked += 1; findings.push({ type: "unlinked_product", entity: "product", severity: "info", message: `Shopify product "${p.title}" (${p.id}) has no EntityLink.` }); }
    }

    // ---- mapping config gaps ----
    const taxCount = await prisma.taxMapping.count({ where: { shopId, enabled: true } });
    if (taxCount === 0) findings.push({ type: "missing_tax_mapping", entity: "mapping", severity: "warning", message: "No enabled tax mappings; orders may fail to apply Odoo taxes." });
    const journalCount = await prisma.paymentMapping.count({ where: { shopId, enabled: true } });
    if (journalCount === 0) findings.push({ type: "missing_journal_mapping", entity: "mapping", severity: "info", message: "No payment→journal mappings; falls back to first bank journal." });
    const locationCount = await prisma.locationMapping.count({ where: { shopId, enabled: true } });
    if (locationCount === 0) findings.push({ type: "missing_location_mapping", entity: "mapping", severity: "info", message: "No location→warehouse mappings; default warehouse used." });

    // ---- partner duplicate check (Odoo email) ----
    const partners = await transport.searchRead("res.partner", { domain: [], fields: ["id", "email"], limit: 5000 });
    const emails = partners.map((p) => (typeof p["email"] === "string" ? (p["email"] as string) : "")).filter(Boolean);
    for (const d of countDupes(emails)) findings.push({ type: "partner_duplicate", entity: "customer", severity: "warning", message: `Odoo partner email "${d.value}" appears ${d.count} times.` });

    const summary = {
      productCount: shopifyProducts.length,
      odooProductCount: odooProducts.length,
      partnerCount,
      unlinkedProducts: unlinked,
      findings: findings.length,
      shopifySkuCount: shopifySkus.length,
      odooSkuCount: odooSkus.length,
    };

    const cur = await prisma.auditRun.findUnique({ where: { id: runId }, select: { status: true } });
    if (cur?.status === "cancelled") return;
    await prisma.auditRun.update({ where: { id: runId }, data: { status: "completed", summary: summary as object, findings: findings as object } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await prisma.auditRun.update({ where: { id: runId }, data: { status: "failed", summary: { error: msg } as object, findings: findings as object } });
    await prisma.syncLog.create({ data: { shopId, level: "error", entity: "audit", message: `audit failed: ${msg}` } }).catch(() => undefined);
  }
}
