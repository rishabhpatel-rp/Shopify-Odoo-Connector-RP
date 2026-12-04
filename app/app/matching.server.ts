import { unauthenticated } from "./shopify.server";
import prisma from "./db.server";
import { resolveOdooStoredConnection } from "./sync-runtime.server";
import { connect, decryptOdooCredentials } from "@shopify-odoo/odoo-client";
import { scoreMatch, type MatchableProduct } from "@shopify-odoo/sync";

const SHOPIFY_PRODUCTS_QUERY = `#graphql
query MatchProducts($cursor: String) {
  products(first: 100, after: $cursor) {
    pageInfo { hasNextPage endCursor }
    nodes { id title variants(first: 100) { nodes { sku barcode } } }
  }
}`;

interface ShopifyNode { id: string; title: string; variants: { nodes: Array<{ sku: string | null; barcode: string | null }> } }

function shopifyView(p: ShopifyNode): MatchableProduct {
  const v = p.variants.nodes[0];
  return { title: p.title, sku: v?.sku ?? null, barcode: v?.barcode ?? null };
}

/** Wave E3: run product matching Shopify↔Odoo; upsert pending MatchCandidate rows. Returns count. */
export async function runMatching(shopId: string, entity = "product"): Promise<number> {
  if (entity !== "product") return 0; // currently product matching
  const stored = await resolveOdooStoredConnection(shopId);
  if (!stored) throw new Error("E_ODOO_CONFIG: no Odoo connection");
  const creds = decryptOdooCredentials(stored);
  const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });
  const { admin } = await unauthenticated.admin(shopId);

  const odoo = await transport.searchRead("product.template", { domain: [], fields: ["id", "name", "default_code"], limit: 5000 });
  const odooMatchables = odoo.map((o) => ({ id: String(o["id"]), view: { title: typeof o["name"] === "string" ? (o["name"] as string) : "", sku: typeof o["default_code"] === "string" ? (o["default_code"] as string) : null, barcode: null } as MatchableProduct }));

  const shopifyProducts: ShopifyNode[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 50; page++) {
    const res = await admin.graphql(SHOPIFY_PRODUCTS_QUERY, { variables: { cursor } });
    const json = (await res.json()) as { data?: { products?: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ShopifyNode[] } } };
    const conn = json.data?.products;
    if (!conn) break;
    shopifyProducts.push(...conn.nodes);
    if (!conn.pageInfo.hasNextPage) break;
    cursor = conn.pageInfo.endCursor;
  }

  let created = 0;
  for (const sp of shopifyProducts) {
    const target = shopifyView(sp);
    let best: { id: string; score: number; method: string } | null = null;
    for (const o of odooMatchables) {
      const s = scoreMatch(target, o.view);
      if (!best || s.score > best.score) best = { id: o.id, score: s.score, method: s.method };
    }
    if (!best || best.score <= 0) continue;
    // skip if already linked
    const linked = await prisma.entityLink.findFirst({ where: { shopId, entityType: "product", shopifyId: sp.id } });
    if (linked) continue;
    const existing = await prisma.matchCandidate.findFirst({ where: { shopId, entity: "product", shopifyId: sp.id, odooId: best.id, status: "pending" } });
    if (existing) {
      await prisma.matchCandidate.update({ where: { id: existing.id }, data: { score: best.score, method: best.method } });
    } else {
      await prisma.matchCandidate.create({ data: { shopId, entity: "product", shopifyId: sp.id, odooId: best.id, score: best.score, method: best.method, status: "pending" } });
    }
    created += 1;
  }
  return created;
}
