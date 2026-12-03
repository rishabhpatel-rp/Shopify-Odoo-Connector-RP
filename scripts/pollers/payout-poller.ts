import { unauthenticated } from "../../app/app/shopify.server.js";
import prisma from "../../app/app/db.server.js";

const appDir = new URL("../../app/app/", import.meta.url).pathname;

type Money = { amount?: string | number; currencyCode?: string } | null;
type BalanceNode = {
  id?: string;
  type?: string;
  amount?: Money;
  fee?: { amount?: string | number } | null;
  net?: { amount?: string | number } | null;
  associatedPayout?: { id?: string } | null;
};
type PayoutNode = { id?: string; net?: Money; issuedAt?: string | null; status?: string | null };

/** Validated 2026-10 (shopify-dev_validate). Required scopes: read_shopify_payments | read_shopify_payments_accounts. */
export const SHOPIFY_PAYMENTS_PAYOUTS_QUERY = `#graphql
  query ShopifyPaymentsPayouts {
    shopifyPaymentsAccount {
      payouts(first: 100) { nodes { id net { amount currencyCode } issuedAt status transactionType summary { __typename } } }
      balanceTransactions(first: 100) { nodes { id type amount { amount currencyCode } fee { amount } net { amount } associatedPayout { id } } }
    }
  }`;

/** Query granted scopes for THIS app installation (no payouts scope needed to ask). Validated 2026-10. */
export const CURRENT_APP_INSTALLATION_SCOPES_QUERY = `#graphql
  query CurrentAppInstallationScopes { currentAppInstallation { accessScopes { handle } } }`;

/** Payouts feature read scopes (Shopify protected data; owner approval required). */
export const PAYOUT_REQUIRED_SCOPES = ["read_shopify_payments", "read_shopify_payments_accounts", "read_shopify_payments_payouts"] as const;
export const PAYOUT_SCOPE_NOTE =
  "Payouts→Odoo journal requires Shopify protected-data approval + one of read_shopify_payments / read_shopify_payments_accounts " +
  "(project also tracks read_shopify_payments_payouts). Granted scopes currently lack it; poller skipped. See docs/SCOPES.md + docs/BLOCKERS.md (BLOCKED-HUMAN).";

function money(m: Money): string {
  return String(m?.amount ?? "0");
}

function mappedType(t: string): "charge" | "refund" | "fee" | "adjustment" | "transfer" | "other" {
  const u = t.toUpperCase();
  if (u.includes("REFUND")) return "refund";
  if (u.includes("FEE")) return "fee";
  if (u.includes("ADJUSTMENT")) return "adjustment";
  if (u.includes("TRANSFER")) return "transfer";
  if (u.includes("CHARGE")) return "charge";
  return "other";
}

function hasPayoutScope(handles: string[], envScopes: string): boolean {
  const granted = new Set([...handles, ...envScopes.split(",").map((x) => x.trim()).filter(Boolean)]);
  return PAYOUT_REQUIRED_SCOPES.some((s) => granted.has(s));
}

async function main(): Promise<void> {
  const { enqueueSyncJob } = await import(appDir + "persistence.server.js");
  const dryRunFlag = process.argv.includes("--dry-run") || process.env.PAYOUT_DRY_RUN === "1";

  const shops = await prisma.odooConnection.findMany({ where: { status: "ok" }, select: { shopId: true } });
  for (const { shopId } of shops) {
    const setting = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId, entity: "payout" } } });
    const options = (setting?.options && typeof setting.options === "object" && !Array.isArray(setting.options) ? setting.options : {}) as Record<string, unknown>;
    const enabled = (setting?.enabled ?? false) && options["pollEnabled"] !== false;
    if (!enabled) continue;
    const dryRun = dryRunFlag || options["dryRun"] === true;
    const cursor = typeof options["payoutCursor"] === "string" ? (options["payoutCursor"] as string) : null;

    const { admin } = await unauthenticated.admin(shopId);

    // protected data: require a payout read scope; owner must approve. dry-run still needs read scope.
    const scopeRes = await admin.graphql(CURRENT_APP_INSTALLATION_SCOPES_QUERY);
    const scopeJson = (await scopeRes.json()) as { data?: { currentAppInstallation?: { accessScopes?: Array<{ handle: string }> } } };
    const handles = (scopeJson.data?.currentAppInstallation?.accessScopes ?? []).map((a) => a.handle);
    if (!hasPayoutScope(handles, process.env.SHOPIFY_SCOPES ?? process.env.SCOPES ?? "")) {
      console.warn(JSON.stringify({ shopId, note: PAYOUT_SCOPE_NOTE }));
      continue;
    }

    const res = await admin.graphql(SHOPIFY_PAYMENTS_PAYOUTS_QUERY);
    const json = (await res.json()) as { data?: { shopifyPaymentsAccount?: { payouts?: { nodes?: PayoutNode[] }; balanceTransactions?: { nodes?: BalanceNode[] } } }; errors?: unknown };
    const payouts = json.data?.shopifyPaymentsAccount?.payouts?.nodes ?? [];
    const txns = json.data?.shopifyPaymentsAccount?.balanceTransactions?.nodes ?? [];

    let lastCursor = cursor;
    for (const p of payouts) {
      if (p.status !== "PAID" || !p.id) continue; // only settled payouts
      if (cursor && p.issuedAt && p.issuedAt < cursor) continue; // payouts since cursor
      // idempotent skip: already linked/enqueued for this payout GID
      const existingLink = await prisma.entityLink.findFirst({ where: { shopId, entityType: "payout", shopifyId: p.id } });
      if (existingLink) {
        if (p.issuedAt && (!lastCursor || p.issuedAt > lastCursor)) lastCursor = p.issuedAt;
        continue;
      }

      const payoutTxns = txns.filter((t) => t.associatedPayout?.id === p.id);
      const lines = payoutTxns.map((t) => ({
        type: mappedType(t.type ?? ""),
        amount: money(t.amount ?? null),
        currencyCode: t.amount?.currencyCode ?? p.net?.currencyCode ?? "USD",
      }));
      // explicit fee lines (fee is separate on ShopifyPaymentsBalanceTransaction)
      for (const t of payoutTxns) {
        const fee = Number(money(t.fee ?? null));
        if (fee > 0) lines.push({ type: "fee", amount: String(fee), currencyCode: p.net?.currencyCode ?? "USD" });
      }

      await enqueueSyncJob({
        shopId,
        entityType: "payout",
        entityId: p.id,
        direction: "shopify_to_odoo",
        source: "schedule",
        operation: "upsert",
        dryRun, // C3.2 dry-run balanced journal; no Odoo write
        payload: {
          direction: "shopify_to_odoo",
          shopifyPayoutGid: p.id,
          status: p.status,
          issuedAt: p.issuedAt ?? undefined,
          netAmount: money(p.net ?? null),
          currencyCode: p.net?.currencyCode ?? "USD",
          lines,
        },
        idempotencyKey: `payout-poller:${shopId}:${p.id}${dryRun ? ":dryrun" : ""}`,
      });
      if (p.issuedAt && (!lastCursor || p.issuedAt > lastCursor)) lastCursor = p.issuedAt;
    }

    // persist cursor (dry-run does not advance the live cursor)
    if (!dryRun && lastCursor !== cursor) {
      await prisma.syncSetting.upsert({
        where: { shopId_entity: { shopId, entity: "payout" } },
        create: { shopId, entity: "payout", enabled: setting?.enabled ?? true, direction: setting?.direction ?? "shopify_to_odoo", schedule: setting?.schedule ?? "realtime", options: { ...options, payoutCursor: lastCursor } },
        update: { options: { ...options, payoutCursor: lastCursor } },
      });
    }
  }
}

void main();
