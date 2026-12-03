import { jsx, jsxs, Fragment } from "react/jsx-runtime";
import { PassThrough } from "stream";
import { renderToPipeableStream } from "react-dom/server";
import { ServerRouter, UNSAFE_withComponentProps, Meta, Links, Outlet, ScrollRestoration, Scripts, redirect, useLoaderData, UNSAFE_withErrorBoundaryProps, useRouteError, useActionData, Form, useRevalidator } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import "@shopify/shopify-app-react-router/adapters/node";
import { shopifyApp, AppDistribution, ApiVersion, boundary } from "@shopify/shopify-app-react-router/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import { PrismaClient } from "@prisma/client";
import { timingSafeEqual, createHmac, createHash, randomBytes, createCipheriv, createDecipheriv, scryptSync } from "node:crypto";
import { Redis } from "ioredis";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { useRef, useState, useEffect } from "react";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
if (process.env.NODE_ENV !== "production") {
  if (!global.prismaGlobal) {
    global.prismaGlobal = new PrismaClient();
  }
}
const prisma = global.prismaGlobal ?? new PrismaClient();
const scopesEnv = process.env.SHOPIFY_SCOPES ?? process.env.SCOPES ?? "";
const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY ?? "",
  apiSecretKey: process.env.SHOPIFY_API_SECRET ?? "",
  apiVersion: ApiVersion.October26,
  scopes: scopesEnv.split(",").map((s) => s.trim()).filter(Boolean),
  appUrl: process.env.SHOPIFY_APP_URL ?? "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.AppStore,
  future: {
    expiringOfflineAccessTokens: true
  },
  ...process.env.SHOP_CUSTOM_DOMAIN ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] } : {}
});
ApiVersion.October26;
const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
const authenticate = shopify.authenticate;
const unauthenticated = shopify.unauthenticated;
shopify.login;
shopify.registerWebhooks;
shopify.sessionStorage;
const streamTimeout = 5e3;
async function handleRequest(request, responseStatusCode, responseHeaders, reactRouterContext) {
  addDocumentResponseHeaders(request, responseHeaders);
  const userAgent = request.headers.get("user-agent");
  const callbackName = isbot(userAgent ?? "") ? "onAllReady" : "onShellReady";
  return new Promise((resolve, reject) => {
    const { pipe, abort } = renderToPipeableStream(
      /* @__PURE__ */ jsx(
        ServerRouter,
        {
          context: reactRouterContext,
          url: request.url
        }
      ),
      {
        [callbackName]: () => {
          const body = new PassThrough();
          const stream = createReadableStreamFromReadable(body);
          responseHeaders.set("Content-Type", "text/html");
          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode
            })
          );
          pipe(body);
        },
        onShellError(error) {
          reject(error);
        },
        onError(error) {
          responseStatusCode = 500;
          console.error(error);
        }
      }
    );
    setTimeout(() => abort(), streamTimeout + 1e3);
  });
}
const entryServer = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: handleRequest,
  streamTimeout
}, Symbol.toStringTag, { value: "Module" }));
const root = UNSAFE_withComponentProps(function App() {
  return /* @__PURE__ */ jsxs("html", {
    lang: "en",
    children: [/* @__PURE__ */ jsxs("head", {
      children: [/* @__PURE__ */ jsx("meta", {
        charSet: "utf-8"
      }), /* @__PURE__ */ jsx("meta", {
        name: "viewport",
        content: "width=device-width,initial-scale=1"
      }), /* @__PURE__ */ jsx("link", {
        rel: "preconnect",
        href: "https://cdn.shopify.com/"
      }), /* @__PURE__ */ jsx("link", {
        rel: "stylesheet",
        href: "https://cdn.shopify.com/static/fonts/inter/v4/styles.css"
      }), /* @__PURE__ */ jsx(Meta, {}), /* @__PURE__ */ jsx(Links, {}), /* @__PURE__ */ jsx("style", {
        children: `
          :root {
            --connector-page-max: 966px;
            --p-page-container-max-inline-size: 966px;
            --pc-page-container-max-inline-size: 966px;
          }
          s-page {
            --pc-page-container-max-inline-size: var(--connector-page-max);
            max-inline-size: var(--connector-page-max);
            margin-inline: auto;
            box-sizing: border-box;
          }
          .connector-page-shell {
            max-width: 966px;
            margin-inline: auto;
            width: 100%;
          }
        `
      })]
    }), /* @__PURE__ */ jsxs("body", {
      children: [/* @__PURE__ */ jsx(Outlet, {}), /* @__PURE__ */ jsx(ScrollRestoration, {}), /* @__PURE__ */ jsx(Scripts, {})]
    })]
  });
});
const route0 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: root
}, Symbol.toStringTag, { value: "Module" }));
const action$h = async ({
  request
}) => {
  const {
    payload,
    session,
    topic,
    shop
  } = await authenticate.webhook(request);
  const current = payload.current;
  if (session && Array.isArray(current)) {
    await prisma.session.update({
      where: {
        id: session.id
      },
      data: {
        scope: current.join(",")
      }
    });
  }
  return new Response();
};
const route1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$h
}, Symbol.toStringTag, { value: "Module" }));
async function handlePrivacyWebhook(ctx, hooks) {
  switch (ctx.topic) {
    case "customers/data_request": {
      const customerId = extractCustomerId(ctx.rawBody);
      await hooks.onCustomerDataRequest(ctx, customerId);
      return { topic: ctx.topic, accepted: true, action: "recorded data request" };
    }
    case "customers/redact": {
      const customerId = extractCustomerId(ctx.rawBody);
      await hooks.onCustomerRedact(ctx, customerId);
      return { topic: ctx.topic, accepted: true, action: "redacted customer" };
    }
    case "shop/redact": {
      await hooks.onShopRedact(ctx);
      return { topic: ctx.topic, accepted: true, action: "redacted shop" };
    }
    case "app/uninstalled": {
      await hooks.onAppUninstalled(ctx);
      return { topic: ctx.topic, accepted: true, action: "uninstalled + cleaned up" };
    }
    default:
      return { topic: ctx.topic, accepted: true, action: "noop" };
  }
}
function extractCustomerId(rawBody) {
  try {
    const parsed = JSON.parse(rawBody);
    const id = parsed.customer?.id ?? parsed.customer_id;
    return id === void 0 || id === null ? null : String(id);
  } catch {
    return null;
  }
}
class TenantError extends Error {
  code = "E_TENANT_ISOLATION";
  constructor(message) {
    super(message);
    this.name = "TenantError";
  }
}
function assertShopId(shopId) {
  if (typeof shopId !== "string" || shopId.trim() === "") {
    throw new TenantError("E_TENANT_ISOLATION: shopId required (multi-tenant; rule 0.3)");
  }
  return shopId;
}
const WEBHOOK_TOPIC_TO_ENTITY = {
  // slash-form (shopify.dev slash topics; shopify.app.toml)
  "products/create": "product",
  "products/update": "product",
  "products/delete": "product",
  "orders/create": "order",
  "orders/updated": "order",
  "orders/cancelled": "order",
  "orders/paid": "order",
  "orders/fulfilled": "order",
  "inventory_levels/update": "inventory",
  "customers/create": "customer",
  "customers/update": "customer",
  "customers/delete": "customer",
  "refunds/create": "refund",
  // enum-form (WebhookSubscriptionTopic returned by authenticate.webhook)
  "products_create": "product",
  "products_update": "product",
  "products_delete": "product",
  "orders_create": "order",
  "orders_updated": "order",
  "orders_cancelled": "order",
  "orders_paid": "order",
  "orders_fulfilled": "order",
  "inventory_levels_update": "inventory",
  "customers_create": "customer",
  "customers_update": "customer",
  "customers_delete": "customer",
  "refunds_create": "refund"
};
function entityTypeForTopic(topic) {
  return WEBHOOK_TOPIC_TO_ENTITY[topic.trim().toLowerCase()] ?? null;
}
function extractEntityId(entityType, payload) {
  const p = payload;
  if (entityType === "inventory") {
    const item = p["inventory_item_id"] ?? p["inventoryItemId"];
    const loc = p["location_id"] ?? p["locationId"];
    if (item !== void 0 && item !== null) return `${item}:${loc ?? ""}`;
  }
  if (entityType === "refund") {
    const id2 = p["id"] ?? p["refund_id"] ?? p["order_id"];
    return id2 === void 0 || id2 === null ? null : String(id2);
  }
  const id = p["admin_graphql_api_id"] ?? p["id"] ?? p["gid"];
  return id === void 0 || id === null ? null : String(id);
}
function webhookToJobBody(shopId, topic, payload, webhookId, triggeredAt) {
  const entityType = entityTypeForTopic(topic);
  if (!entityType) return null;
  const entityId = extractEntityId(entityType, payload);
  if (!entityId) return null;
  const body = { source: "webhook", topic, entityType, entityId, webhookId, payload, ...triggeredAt ? { triggeredAt } : {} };
  return { shopId, body, serializationKey: `${shopId}:${entityType}:${entityId}` };
}
async function enqueueWebhookJob(queue, input) {
  const job = webhookToJobBody(input.shopId, input.topic, input.payload, input.webhookId, input.triggeredAt);
  if (!job) return null;
  return queue.enqueue({ shopId: job.shopId, body: job.body, serializationKey: job.serializationKey });
}
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
function escapeCell(raw) {
  if (raw === null || raw === void 0) return "";
  let s;
  if (raw instanceof Date) s = raw.toISOString();
  else if (typeof raw === "number") return Number.isFinite(raw) ? String(raw) : "";
  else if (typeof raw === "boolean") s = raw ? "true" : "false";
  else s = String(raw);
  if (typeof raw === "string" && FORMULA_TRIGGER.test(s)) s = `'${s}`;
  if (/["\r\n,]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
function toCsv(rows, columns) {
  const header = columns.map((c) => escapeCell(c.header)).join(",");
  const body = rows.map((row) => columns.map((c) => escapeCell(c.value(row))).join(","));
  return [header, ...body].join("\r\n") + "\r\n";
}
function objectsToCsv(rows, columns) {
  const cols = columns ?? [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return toCsv(rows, cols.map((k) => ({ header: k, value: (r) => r[k] })));
}
const SYNC_JOB_COLUMNS = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entityType", value: (r) => r.entityType },
  { header: "entityId", value: (r) => r.entityId },
  { header: "direction", value: (r) => r.direction },
  { header: "status", value: (r) => r.status },
  { header: "attempts", value: (r) => r.attempts },
  { header: "source", value: (r) => r.source },
  { header: "error", value: (r) => r.error ?? r.lastError ?? null },
  { header: "startedAt", value: (r) => iso(r.startedAt) },
  { header: "finishedAt", value: (r) => iso(r.finishedAt) },
  { header: "createdAt", value: (r) => iso(r.createdAt) }
];
const SYNC_LOG_COLUMNS = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "jobId", value: (r) => r.jobId ?? null },
  { header: "level", value: (r) => r.level },
  { header: "entity", value: (r) => r.entity ?? null },
  { header: "entityId", value: (r) => r.entityId ?? null },
  { header: "code", value: (r) => r.code ?? null },
  { header: "message", value: (r) => r.message },
  { header: "createdAt", value: (r) => iso(r.createdAt) }
];
const ENTITY_LINK_COLUMNS = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entityType", value: (r) => r.entityType },
  { header: "shopifyId", value: (r) => r.shopifyId },
  { header: "odooModel", value: (r) => r.odooModel },
  { header: "odooId", value: (r) => r.odooId },
  { header: "status", value: (r) => r.status },
  { header: "lastWrittenBy", value: (r) => r.lastWrittenBy ?? null },
  { header: "lastSyncedAt", value: (r) => iso(r.lastSyncedAt) }
];
const CONFLICT_COLUMNS = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entity", value: (r) => r.entity },
  { header: "field", value: (r) => r.field },
  { header: "resolution", value: (r) => r.resolution ?? null },
  { header: "resolvedAt", value: (r) => iso(r.resolvedAt) },
  { header: "createdAt", value: (r) => iso(r.createdAt) }
];
const IMPORT_RUN_COLUMNS = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entity", value: (r) => r.entity },
  { header: "status", value: (r) => r.status },
  { header: "cursor", value: (r) => r.cursor ?? null },
  { header: "createdAt", value: (r) => iso(r.createdAt) },
  { header: "updatedAt", value: (r) => iso(r.updatedAt) }
];
function iso(v) {
  if (v === null || v === void 0) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}
function syncJobsToCsv(rows) {
  return toCsv(rows, SYNC_JOB_COLUMNS);
}
function syncLogsToCsv(rows) {
  return toCsv(rows, SYNC_LOG_COLUMNS);
}
function entityLinksToCsv(rows) {
  return toCsv(rows, ENTITY_LINK_COLUMNS);
}
function conflictsToCsv(rows) {
  return toCsv(rows, CONFLICT_COLUMNS);
}
function importRunsToCsv(rows) {
  return toCsv(rows, IMPORT_RUN_COLUMNS);
}
function csvResponseHeaders(filename) {
  return {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`
  };
}
const BRIDGE_SIGNATURE_PREFIX = "v1=";
const DEFAULT_BRIDGE_REPLAY_TOLERANCE_MS = 5 * 6e4;
function bridgeSigningString(timestamp, nonce, rawBody) {
  return `${timestamp}.${nonce}.${rawBody}`;
}
function signBridgePayload(secret, timestamp, nonce, rawBody) {
  return createHmac("sha256", secret).update(bridgeSigningString(timestamp, nonce, rawBody), "utf8").digest("hex");
}
function verifyBridgeSignature(secret, timestamp, nonce, rawBody, signatureHeader) {
  if (!secret || !signatureHeader) return false;
  let provided = signatureHeader.trim();
  if (provided.startsWith(BRIDGE_SIGNATURE_PREFIX)) provided = provided.slice(BRIDGE_SIGNATURE_PREFIX.length);
  const expected = signBridgePayload(secret, timestamp, nonce, rawBody);
  let a;
  let b;
  try {
    a = Buffer.from(provided, "hex");
    b = Buffer.from(expected, "hex");
  } catch {
    return false;
  }
  if (a.length === 0 || a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
function parseTimestampMs(ts) {
  const trimmed = ts.trim();
  if (trimmed === "") return null;
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return trimmed.length <= 10 ? n * 1e3 : n;
  }
  const t2 = Date.parse(trimmed);
  return Number.isNaN(t2) ? null : t2;
}
const BRIDGE_ACTIONS = /* @__PURE__ */ new Set(["create", "write", "unlink"]);
function bridgeModelToEntityType(model) {
  switch (model) {
    case "product.template":
    case "product.product":
      return "product";
    case "res.partner":
      return "customer";
    case "sale.order":
      return "order";
    case "account.move":
      return "order";
    case "stock.picking":
      return "fulfillment";
    default:
      return null;
  }
}
function bridgeActionToOperation(action2) {
  switch (action2) {
    case "create":
      return "create";
    case "write":
      return "update";
    case "unlink":
      return "delete";
  }
}
async function verifyBridgePush(input) {
  const shopId = (input.shopId ?? "").trim();
  const timestamp = (input.timestamp ?? "").trim();
  const nonce = (input.nonce ?? "").trim();
  const signature = (input.signature ?? "").trim();
  const tolerance = input.toleranceMs ?? DEFAULT_BRIDGE_REPLAY_TOLERANCE_MS;
  const now = input.now ?? Date.now();
  if (!shopId) return { ok: false, failure: "missing_shop" };
  if (!signature) return { ok: false, failure: "missing_signature" };
  if (!timestamp) return { ok: false, failure: "missing_timestamp" };
  if (!nonce) return { ok: false, failure: "missing_nonce" };
  const tsMs = parseTimestampMs(timestamp);
  if (tsMs === null) return { ok: false, failure: "malformed" };
  if (Math.abs(now - tsMs) > tolerance) return { ok: false, failure: "stale_timestamp" };
  let secret;
  try {
    secret = await input.resolveSecret(shopId);
  } catch {
    secret = null;
  }
  if (!secret) return { ok: false, failure: "unknown_shop" };
  if (!verifyBridgeSignature(secret, timestamp, nonce, input.rawBody, signature)) {
    return { ok: false, failure: "bad_signature" };
  }
  const nonceKey = `${shopId}:${nonce}`;
  if (input.replayStore) {
    if (await input.replayStore.seen(nonceKey)) return { ok: false, failure: "replayed_nonce" };
    await input.replayStore.remember(nonceKey, tolerance);
  }
  let body;
  try {
    body = JSON.parse(input.rawBody);
  } catch {
    return { ok: false, failure: "malformed" };
  }
  const model = typeof body.model === "string" ? body.model : "";
  const action2 = body.action;
  const odooId = body.odooId;
  if (!model || !BRIDGE_ACTIONS.has(action2) || (odooId === void 0 || odooId === null || odooId === "")) {
    return { ok: false, failure: "malformed" };
  }
  if (body.shopId && body.shopId.trim() !== shopId) return { ok: false, failure: "unknown_shop" };
  const event = {
    shopId,
    model,
    odooId,
    action: action2,
    xShopifyId: body.xShopifyId ?? null,
    companyId: body.companyId ?? null,
    changedFields: Array.isArray(body.changedFields) ? body.changedFields.map(String) : [],
    ...body.occurredAt !== void 0 ? { occurredAt: body.occurredAt } : {},
    payload: body.payload ?? null
  };
  return { ok: true, event };
}
function hashApiKey(key) {
  return createHash("sha256").update(key, "utf8").digest("hex");
}
function constantTimeEqualHex(a, b) {
  let ba;
  let bb;
  try {
    ba = Buffer.from(a, "hex");
    bb = Buffer.from(b, "hex");
  } catch {
    return false;
  }
  if (ba.length === 0 || ba.length !== bb.length) return false;
  try {
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}
function parseScopes(scopes) {
  return scopes.split(",").map((s) => s.trim()).filter(Boolean);
}
function hasScope(key, scope) {
  const s = parseScopes(key.scopes);
  return s.includes("*") || s.includes(scope);
}
async function verifyApiKey(authorizationHeader, store, opts = {}) {
  const header = (authorizationHeader ?? "").trim();
  if (!header) return { ok: false, failure: "missing" };
  const m = /^Bearer\s+(\S+)$/i.exec(header);
  if (!m) return { ok: false, failure: "malformed" };
  const presented = m[1];
  const keyHash = hashApiKey(presented);
  const rec = await store.findByHash(keyHash);
  if (!rec || !constantTimeEqualHex(rec.keyHash, keyHash)) return { ok: false, failure: "unknown" };
  if (!rec.enabled) return { ok: false, failure: "disabled" };
  if (opts.requiredScope && !hasScope(rec, opts.requiredScope)) return { ok: false, failure: "insufficient_scope" };
  if (opts.rateLimiter && !opts.rateLimiter.tryConsume(`${rec.shopId}:${rec.id}`)) return { ok: false, failure: "rate_limited" };
  await store.touchLastUsed(rec.id, opts.nowIso ?? (/* @__PURE__ */ new Date()).toISOString());
  return { ok: true, key: rec };
}
class RateLimiter {
  constructor(capacity = 100, refillPerMs = 100 / 6e4, now = () => Date.now()) {
    this.capacity = capacity;
    this.refillPerMs = refillPerMs;
    this.now = now;
  }
  capacity;
  refillPerMs;
  now;
  buckets = /* @__PURE__ */ new Map();
  tryConsume(id, cost = 1) {
    const t2 = this.now();
    const b = this.buckets.get(id) ?? { tokens: this.capacity, lastMs: t2 };
    const refilled = Math.min(this.capacity, b.tokens + (t2 - b.lastMs) * this.refillPerMs);
    if (refilled < cost) {
      this.buckets.set(id, { tokens: refilled, lastMs: t2 });
      return false;
    }
    this.buckets.set(id, { tokens: refilled - cost, lastMs: t2 });
    return true;
  }
}
const CUSTOMER_ENTITY = "customer";
function customerKeys(shopId, customerId) {
  if (!customerId) return [];
  const bare = customerId.replace(/^gid:\/\/shopify\/Customer\//, "");
  return [`gid://shopify/Customer/${bare}`, bare, `${shopId}::${bare}`];
}
function dbPrivacyHooks(db) {
  return {
    // customers/data_request: record request; no raw PII stored, so nothing else to return. Idempotent.
    onCustomerDataRequest: async (ctx, customerId) => {
      const keys = customerKeys(ctx.shopId, customerId);
      await db.privacyRequest.create({
        data: { shopId: ctx.shopId, topic: "customers/data_request", customerId: customerId ?? null, status: "received", note: keys.length ? "no raw PII stored; link/hash metadata only" : "no customer id provided" }
      });
    },
    // customers/redact: delete/redact stored customer data for this shop. Never throws on already-redacted.
    onCustomerRedact: async (ctx, customerId) => {
      const shopId = ctx.shopId;
      const keys = customerKeys(shopId, customerId);
      await db.privacyRequest.create({ data: { shopId, topic: "customers/redact", customerId: customerId ?? null, status: "received" } });
      await db.entityLink.deleteMany({ where: { shopId, entityType: CUSTOMER_ENTITY, ...keys.length ? { shopifyId: { in: keys } } : {} } });
      if (keys.length) {
        await db.syncJob.deleteMany({ where: { shopId, entityType: CUSTOMER_ENTITY, entityId: { in: keys } } });
        await db.syncLog.deleteMany({ where: { shopId, entity: CUSTOMER_ENTITY, entityId: { in: keys } } });
        const events = await db.webhookEvent.findMany({ where: { shopId, rawBody: { contains: keys[keys.length - 1] ?? customerId ?? "" } } });
        for (const e of events) await db.webhookEvent.deleteMany({ where: { shopId, scopedDedupeKey: e.scopedDedupeKey } });
      }
      await db.privacyRequest.updateMany({ where: { shopId, topic: "customers/redact", customerId: customerId ?? null, status: "received" }, data: { status: "completed" } });
    },
    // shop/redact: delete ALL data for this shop (48h after uninstall).
    onShopRedact: async (ctx) => {
      await redactShop(db, ctx.shopId);
    },
    // app/uninstalled: full cleanup incl webhook removal + credential deletion (see app route for webhook removal).
    onAppUninstalled: async (ctx) => {
      await deleteCredentials(db, ctx.shopId);
      await db.session.deleteMany({ where: { shop: ctx.shopId } });
      await db.shop.updateMany({ where: { shopId: ctx.shopId }, data: { uninstalledAt: /* @__PURE__ */ new Date(), accessTokenEnc: null } });
    }
  };
}
async function redactShop(db, shopId) {
  await db.syncLog.deleteMany({ where: { shopId } });
  await db.syncJob.deleteMany({ where: { shopId } });
  await db.entityLink.deleteMany({ where: { shopId } });
  await db.webhookEvent.deleteMany({ where: { shopId } });
  await db.syncSetting.deleteMany({ where: { shopId } });
  await db.taxMapping.deleteMany({ where: { shopId } });
  await db.paymentMapping.deleteMany({ where: { shopId } });
  await db.shippingMapping.deleteMany({ where: { shopId } });
  await db.locationMapping.deleteMany({ where: { shopId } });
  await db.journalMapping.deleteMany({ where: { shopId } });
  await db.pricelistMapping.deleteMany({ where: { shopId } });
  await db.ruleSet.deleteMany({ where: { shopId } });
  await db.matchCandidate.deleteMany({ where: { shopId } });
  await db.conflictRecord.deleteMany({ where: { shopId } });
  await db.auditRun.deleteMany({ where: { shopId } });
  await db.importRun.deleteMany({ where: { shopId } });
  await db.alert.deleteMany({ where: { shopId } });
  await db.apiKey.deleteMany({ where: { shopId } });
  await db.privacyRequest.deleteMany({ where: { shopId } });
  await db.odooConnection.deleteMany({ where: { shopId } });
  await db.session.deleteMany({ where: { shop: shopId } });
  await db.workerHeartbeat.deleteMany({ where: { shopId } }).catch(() => {
  });
  await db.shop.deleteMany({ where: { shopId } }).catch(() => {
  });
}
async function deleteCredentials(db, shopId) {
  await db.odooConnection.deleteMany({ where: { shopId } });
}
const WEBHOOK_SUBSCRIPTIONS_QUERY = `query { webhookSubscriptions(first: 100) { nodes { id } } }`;
const WEBHOOK_SUBSCRIPTION_DELETE = `mutation WebhookSubscriptionDelete($id: ID!) { webhookSubscriptionDelete(id: $id) { userErrors { field message } deletedWebhookSubscriptionId } }`;
const action$g = async ({
  request
}) => {
  const {
    shop
  } = await authenticate.webhook(request);
  await removeShopifyWebhooks(shop);
  await handlePrivacyWebhook({
    shopId: shop,
    topic: "app/uninstalled",
    rawBody: "",
    receivedAt: (/* @__PURE__ */ new Date()).toISOString()
  }, dbPrivacyHooks(prisma));
  return new Response();
};
async function removeShopifyWebhooks(shopId) {
  try {
    const {
      admin
    } = await unauthenticated.admin(shopId);
    const listRes = await admin.graphql(WEBHOOK_SUBSCRIPTIONS_QUERY);
    const list = await listRes.json();
    const nodes = list.data?.webhookSubscriptions?.nodes ?? [];
    for (const n of nodes) {
      try {
        await admin.graphql(WEBHOOK_SUBSCRIPTION_DELETE, {
          variables: {
            id: n.id
          }
        });
      } catch {
      }
    }
  } catch {
  }
}
const route2 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$g
}, Symbol.toStringTag, { value: "Module" }));
const PRIVACY = /* @__PURE__ */ new Set(["customers/data_request", "customers/redact", "shop/redact"]);
const action$f = async ({
  request
}) => {
  const rawBody = await request.clone().text();
  const {
    shop,
    topic
  } = await authenticate.webhook(request);
  const normalized = String(topic).toLowerCase().replace(/_/g, "/");
  const slashTopic = normalized.includes("/") ? normalized : normalized.replace("customersdatarequest", "customers/data_request").replace("customersredact", "customers/redact").replace("shopredact", "shop/redact");
  let privacyTopic = null;
  if (PRIVACY.has(slashTopic)) privacyTopic = slashTopic;
  else if (String(topic) === "CUSTOMERS_DATA_REQUEST") privacyTopic = "customers/data_request";
  else if (String(topic) === "CUSTOMERS_REDACT") privacyTopic = "customers/redact";
  else if (String(topic) === "SHOP_REDACT") privacyTopic = "shop/redact";
  if (privacyTopic) {
    await handlePrivacyWebhook({
      shopId: shop,
      topic: privacyTopic,
      rawBody,
      receivedAt: (/* @__PURE__ */ new Date()).toISOString()
    }, dbPrivacyHooks(prisma));
  }
  return new Response();
};
const route3 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$f
}, Symbol.toStringTag, { value: "Module" }));
class PrismaApiKeyStore {
  async findByHash(keyHash) {
    const r = await prisma.apiKey.findUnique({ where: { keyHash } });
    if (!r) return null;
    return { id: r.id, shopId: r.shopId, name: r.name, keyHash: r.keyHash, keyPrefix: r.keyPrefix, scopes: r.scopes, enabled: r.enabled, lastUsedAt: r.lastUsedAt?.toISOString() ?? null };
  }
  async touchLastUsed(id, atIso) {
    await prisma.apiKey.update({ where: { id }, data: { lastUsedAt: new Date(atIso) } });
  }
}
const apiRateLimiter = new RateLimiter(120, 120 / 6e4);
class ApiKeyError extends Error {
  constructor(failure, httpStatus) {
    super(`E_API_KEY_${failure.toUpperCase()}`);
    this.failure = failure;
    this.httpStatus = httpStatus;
    this.name = "ApiKeyError";
  }
  failure;
  httpStatus;
}
async function requireApiKey(request, opts = {}) {
  const result = await verifyApiKey(request.headers.get("authorization"), new PrismaApiKeyStore(), { requiredScope: opts.requiredScope, rateLimiter: apiRateLimiter });
  if (!result.ok || !result.key) throw new ApiKeyError(result.failure ?? "unknown", httpStatusFor(result.failure ?? "unknown"));
  return result.key;
}
function httpStatusFor(failure) {
  switch (failure) {
    case "rate_limited":
      return 429;
    case "insufficient_scope":
      return 403;
    case "disabled":
      return 403;
    case "missing":
    case "malformed":
    case "unknown":
      return 401;
    default:
      return 401;
  }
}
const loader$k = async ({
  request
}) => {
  try {
    const key = await requireApiKey(request, {
      requiredScope: "read"
    });
    const url = new URL(request.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? "50") || 50));
    const status = url.searchParams.get("status");
    const rows = await prisma.syncJob.findMany({
      where: {
        shopId: key.shopId,
        ...status ? {
          status
        } : {}
      },
      orderBy: {
        createdAt: "desc"
      },
      take: limit,
      select: {
        id: true,
        entityType: true,
        entityId: true,
        direction: true,
        status: true,
        attempts: true,
        source: true,
        createdAt: true,
        finishedAt: true
      }
    });
    return json$4({
      data: rows,
      count: rows.length,
      shopId: key.shopId
    }, 200);
  } catch (err) {
    if (err instanceof ApiKeyError) return json$4({
      error: err.message,
      failure: err.failure
    }, err.httpStatus);
    return json$4({
      error: "E_API_INTERNAL"
    }, 500);
  }
};
function json$4(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json"
    }
  });
}
const route4 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$k
}, Symbol.toStringTag, { value: "Module" }));
const loader$j = async ({
  request
}) => {
  try {
    await requireApiKey(request, {
      requiredScope: "read"
    });
    return json$3({
      error: "E_NOT_IMPLEMENTED",
      stub: true,
      feature: "outgoing_webhooks",
      message: "Public outgoing-webhook subscriptions are a stub; internal webhooks still work."
    }, 501);
  } catch (err) {
    if (err instanceof ApiKeyError) return json$3({
      error: err.message,
      failure: err.failure
    }, err.httpStatus);
    return json$3({
      error: "E_API_INTERNAL"
    }, 500);
  }
};
const action$e = async ({
  request
}) => {
  try {
    await requireApiKey(request, {
      requiredScope: "write"
    });
    return json$3({
      error: "E_NOT_IMPLEMENTED",
      stub: true,
      feature: "outgoing_webhooks"
    }, 501);
  } catch (err) {
    if (err instanceof ApiKeyError) return json$3({
      error: err.message,
      failure: err.failure
    }, err.httpStatus);
    return json$3({
      error: "E_API_INTERNAL"
    }, 500);
  }
};
function json$3(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json"
    }
  });
}
const route5 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$e,
  loader: loader$j
}, Symbol.toStringTag, { value: "Module" }));
class OdooError extends Error {
  code;
  httpStatus;
  cause;
  constructor(code, message, opts) {
    super(message);
    this.name = "OdooError";
    this.code = code;
    this.httpStatus = opts?.httpStatus ?? null;
    if (opts?.cause !== void 0) this.cause = opts.cause;
  }
}
const SECRET_KEYS = [
  "apikey",
  "api_key",
  "key",
  "password",
  "passwd",
  "secret",
  "token",
  "authorization",
  "apikeyenc",
  "api_key_enc",
  "bridgesecret"
];
const PII_KEYS = ["email", "phone", "mobile", "street", "street2", "zip", "vat", "name", "firstname", "lastname"];
function redactValue(key, value) {
  const k = key.toLowerCase();
  if (SECRET_KEYS.some((s) => k.includes(s))) return "[REDACTED_SECRET]";
  if (PII_KEYS.some((s) => k === s || k.endsWith("_" + s) || k.includes(s))) return "[REDACTED_PII]";
  return value;
}
function redact(input, depth = 0) {
  if (depth > 8) return "[...]";
  if (Array.isArray(input)) return input.map((v) => redact(v, depth + 1));
  if (input && typeof input === "object") {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      out[k] = redactValue(k, redact(v, depth + 1));
    }
    return out;
  }
  return input;
}
function redactString(s) {
  return s.replace(/bearer\s+[A-Za-z0-9._-]+/gi, "bearer [REDACTED_SECRET]").replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");
}
const BLOCKED_HOSTNAMES = /* @__PURE__ */ new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "kubernetes",
  "kubernetes.default",
  "kubernetes.default.svc"
]);
const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost", ".svc", ".svc.cluster.local", ".cluster.local", ".lan", ".home", ".intranet"];
const BLOCKED_IPS = /* @__PURE__ */ new Set(["169.254.169.254", "100.100.100.200", "192.0.0.192", "fd00:ec2::254", "::ffff:169.254.169.254"]);
function envBool(v) {
  return v === "1" || v?.toLowerCase() === "true" || v?.toLowerCase() === "yes";
}
function ssrfPolicyFromEnv(env = process.env) {
  return {
    allowInsecureHttp: envBool(env["ODOO_ALLOW_INSECURE_HTTP"]),
    allowPrivateNetworks: envBool(env["ODOO_ALLOW_PRIVATE_NETWORKS"]),
    allowedHosts: (env["ODOO_SSRF_ALLOWED_HOSTS"] ?? "").split(",").map((s) => s.trim()).filter(Boolean)
  };
}
function ipv4ToInt(ip) {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const v = Number(p);
    if (v < 0 || v > 255) return null;
    n = n << 8 | v;
  }
  return n >>> 0;
}
function inCidr4(ip, base, bits) {
  const a = ipv4ToInt(ip);
  const b = ipv4ToInt(base);
  if (a === null || b === null) return false;
  const mask = bits === 0 ? 0 : 4294967295 << 32 - bits >>> 0;
  return (a & mask) === (b & mask);
}
const IPV4_BLOCKED_CIDRS = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
  ["255.255.255.255", 32]
];
function normalizeIpv6(ip) {
  return ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
}
function embeddedIpv4(ip6) {
  const s = normalizeIpv6(ip6);
  const m1 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (m1) return m1[1];
  const m2 = /^::(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (m2) return m2[1];
  const m3 = /^::ffff:0:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (m3) return m3[1];
  const m4 = /^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (m4) return m4[1];
  const m5 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
  if (m5) {
    const hi = parseInt(m5[1], 16);
    const lo = parseInt(m5[2], 16);
    return `${hi >> 8 & 255}.${hi & 255}.${lo >> 8 & 255}.${lo & 255}`;
  }
  return null;
}
function isBlockedIp(ipRaw) {
  const ip = ipRaw.trim();
  if (ip === "") return true;
  if (BLOCKED_IPS.has(ip.toLowerCase())) return true;
  if (isIP(ip) === 4) {
    for (const [base, bits] of IPV4_BLOCKED_CIDRS) if (inCidr4(ip, base, bits)) return true;
    return false;
  }
  const v6 = normalizeIpv6(ip);
  if (isIP(v6) === 6) {
    const emb = embeddedIpv4(v6);
    if (emb) {
      for (const [base, bits] of IPV4_BLOCKED_CIDRS) if (inCidr4(emb, base, bits)) return true;
      return false;
    }
    if (v6 === "::1" || v6 === "::") return true;
    if (v6.startsWith("fe80:") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb")) return true;
    if (/^f[cd]/.test(v6)) return true;
    if (v6.startsWith("ff")) return true;
    if (v6.startsWith("2001:db8:")) return true;
    if (v6.startsWith("64:ff9b:")) return true;
    if (v6.startsWith("100::")) return true;
    return false;
  }
  return true;
}
function hostnameBlocked(host, policy) {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (policy.allowedHosts?.includes(h)) return false;
  if (BLOCKED_HOSTNAMES.has(h)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suf) => h.endsWith(suf))) return true;
  if (/^\d+$/.test(h)) return true;
  if (/^0x[0-9a-f]+$/i.test(h)) return true;
  return false;
}
function assertSafeOdooUrl(url, policy = ssrfPolicyFromEnv()) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Invalid Odoo URL`, { cause: void 0 });
  }
  const allowPrivate = policy.allowPrivateNetworks ?? false;
  const allowHttp = policy.allowInsecureHttp ?? false;
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked URL scheme ${u.protocol}`);
  if (u.protocol === "http:" && !allowHttp) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: HTTPS required for Odoo URL`);
  if (u.username || u.password) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Credentials in URL are not allowed`);
  const host = u.hostname;
  if (!host) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Missing host`);
  if (!allowPrivate) {
    if (hostnameBlocked(host, policy)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked hostname`);
    const ipCandidate = host.replace(/^\[|\]$/g, "");
    if (isIP(ipCandidate) !== 0 && isBlockedIp(ipCandidate)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked IP literal`);
  }
  return u;
}
const defaultResolver = async (host) => {
  const res = await lookup(host, { all: true });
  return res.map((r) => ({ address: r.address, family: r.family }));
};
async function resolveAndAssertSafe(url, policy = ssrfPolicyFromEnv(), resolver = defaultResolver) {
  const u = assertSafeOdooUrl(url, policy);
  const allowPrivate = policy.allowPrivateNetworks ?? false;
  if (allowPrivate) return u;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) {
    if (isBlockedIp(host)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked IP literal`);
    return u;
  }
  let addrs;
  try {
    addrs = await resolver(host);
  } catch (err) {
    throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: DNS resolution failed`, { cause: err });
  }
  if (!addrs || addrs.length === 0) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: DNS resolution returned no addresses`);
  for (const a of addrs) {
    if (isBlockedIp(a.address)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked resolved address`);
  }
  return u;
}
const DEFAULT_TIMEOUT_MS$1 = 3e4;
async function safeFetch(url, init = {}, ssrf = ssrfPolicyFromEnv()) {
  if (ssrf !== false) await resolveAndAssertSafe(url, ssrf);
  return fetch(url, { ...init, redirect: "error" });
}
async function httpJson(url, opts = {}) {
  if (opts.ssrf !== false) await resolveAndAssertSafe(url, opts.ssrf ?? ssrfPolicyFromEnv());
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS$1);
  let res;
  try {
    const headers2 = {
      "content-type": "application/json",
      "user-agent": "shopify-odoo-connector/0.0.0",
      ...opts.headers
    };
    const init = {
      method: opts.method ?? (opts.body !== void 0 ? "POST" : "GET"),
      headers: headers2,
      signal: controller.signal,
      redirect: "error"
    };
    if (opts.body !== void 0) init.body = JSON.stringify(opts.body);
    res = await fetch(url, init);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    throw new OdooError(
      isAbort ? "E_ODOO_TIMEOUT" : "E_ODOO_UNREACHABLE",
      isAbort ? `Odoo request timed out after ${opts.timeoutMs ?? DEFAULT_TIMEOUT_MS$1}ms` : `Odoo request failed: ${redactString(String(err))}`,
      { cause: err }
    );
  } finally {
    clearTimeout(timeout);
  }
  const text = await res.text();
  let body = null;
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body };
}
const KNOWN_MAJORS = [16, 17, 18, 19, 20, 21, 22];
function majorFromVersionString(version) {
  const m = /(\d+)/.exec(version);
  if (!m) return null;
  const n = Number(m[1]);
  return KNOWN_MAJORS.includes(n) ? n : null;
}
function normalizeWebVersion(raw) {
  const obj = raw ?? {};
  const version = obj.version ?? "";
  const versionInfo = Array.isArray(obj.version_info) ? obj.version_info : [];
  return { version, version_info: versionInfo, major: majorFromVersionString(version), raw };
}
function normalizeRpcVersion(raw) {
  const obj = raw ?? {};
  const version = obj.server_version ?? obj.server_serie ?? "";
  const versionInfo = Array.isArray(obj.server_version_info) ? obj.server_version_info : [];
  return { version, version_info: versionInfo, major: majorFromVersionString(version), raw };
}
async function fetchWebVersion(baseUrl) {
  try {
    const { status, body } = await httpJson(joinUrl(baseUrl, "/web/version"), { method: "GET" });
    if (status >= 200 && status < 300) return normalizeWebVersion(body);
    return null;
  } catch {
    return null;
  }
}
function joinUrl(base, path) {
  return base.replace(/\/+$/, "") + path;
}
const LOCK_RE = /LockNotAvailable|deadlock|could not obtain lock|lock timeout|serialization failure/i;
function classifyOdooError(err) {
  if (err instanceof OdooError) {
    if (err.code === "E_ODOO_AUTH") return "auth";
    if (err.code === "E_ODOO_SSRF_BLOCKED") return "permanent";
    if (err.code === "E_ODOO_LOCK") return "lock";
    if (LOCK_RE.test(err.message) || LOCK_RE.test(String(err.cause ?? ""))) return "lock";
    if (err.code === "E_ODOO_TIMEOUT" || err.code === "E_ODOO_UNREACHABLE") return "transient";
    if (err.code === "E_ODOO_SERVER") return "transient";
    if (err.code === "E_ODOO_HTTP") return typeof err.httpStatus === "number" && err.httpStatus >= 500 ? "transient" : "permanent";
    if (err.code === "E_ODOO_RPC" || err.code === "E_ODOO_XMLRPC_FAULT") return "permanent";
    return "unknown";
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (LOCK_RE.test(msg)) return "lock";
  if (/ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|network|timeout/i.test(msg)) return "transient";
  return "unknown";
}
function isRetryable(err) {
  const c = classifyOdooError(err);
  return c === "transient" || c === "lock" || c === "unknown";
}
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));
function backoffMs(attempt, cls, opts) {
  if (cls === "lock") {
    return 1e3 + Math.floor(opts.random() * 2e3);
  }
  const exp = Math.min(opts.maxMs, opts.baseMs * 2 ** (attempt - 1));
  const jitter = exp * 0.25 * opts.random();
  return Math.round(exp + jitter);
}
async function withRetry(fn, options = {}) {
  const maxAttempts = options.maxAttempts ?? 5;
  const maxLockAttempts = options.maxLockAttempts ?? 5;
  const baseMs = options.baseMs ?? 250;
  const maxMs = options.maxMs ?? 1e4;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  let attempt = 0;
  let lockAttempts = 0;
  for (; ; ) {
    attempt++;
    try {
      return await fn(attempt);
    } catch (err) {
      const cls = classifyOdooError(err);
      const message = err instanceof Error ? err.message : String(err);
      const lockHit = cls === "lock";
      const limit = lockHit ? maxLockAttempts : maxAttempts;
      const used = lockHit ? ++lockAttempts : attempt;
      if (!isRetryable(err) || used >= limit) throw err;
      const delayMs = backoffMs(attempt, cls, { baseMs, maxMs, random });
      options.onRetry?.({ attempt, class: cls, delayMs, message });
      await sleep(delayMs);
    }
  }
}
let rpcId = 0;
class JsonRpcTransport {
  adapter = "jsonrpc";
  credentials;
  uid = null;
  constructor(credentials) {
    this.credentials = credentials;
  }
  rpcUrl() {
    return joinUrl(this.credentials.url, "/jsonrpc");
  }
  async call(service, method, args) {
    return withRetry(async () => {
      const payload = {
        jsonrpc: "2.0",
        method: "call",
        params: { service, method, args },
        id: ++rpcId
      };
      const { status, body } = await httpJson(this.rpcUrl(), { body: payload });
      if (status === 401 || status === 403) {
        throw new OdooError("E_ODOO_AUTH", `Odoo rejected credentials (HTTP ${status})`, { httpStatus: status });
      }
      if (status >= 500) {
        throw new OdooError("E_ODOO_SERVER", `Odoo server error (HTTP ${status})`, { httpStatus: status });
      }
      const res = body ?? {};
      if (res.error) {
        const msg = redactString(res.error.message ?? "Odoo RPC error");
        const isAuth = /authentication|AccessDenied|access denied|session expired/i.test(msg);
        throw new OdooError(isAuth ? "E_ODOO_AUTH" : "E_ODOO_RPC", msg, { httpStatus: status, cause: res.error.data });
      }
      if (status >= 400) throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}`, { httpStatus: status, cause: body });
      return res.result;
    });
  }
  async serverVersion() {
    const web = await fetchWebVersion(this.credentials.url);
    if (web && web.version) return web;
    const raw = await this.call("common", "version", []);
    return normalizeRpcVersion(raw);
  }
  async authenticate() {
    const { db, username, apiKey } = this.credentials;
    const uid = await this.call("common", "authenticate", [db, username, apiKey, {}]);
    if (uid === false || typeof uid !== "number") {
      throw new OdooError("E_ODOO_AUTH", "Odoo authentication failed (check db, username, API key)");
    }
    this.uid = uid;
    return uid;
  }
  async ensureUid() {
    if (this.uid === null) await this.authenticate();
    return this.uid;
  }
  async executeKw(model, method, args, kwargs) {
    const uid = await this.ensureUid();
    const { db, apiKey } = this.credentials;
    return this.call("object", "execute_kw", [db, uid, apiKey, model, method, args, kwargs ?? {}]);
  }
  callMethod(model, method, args, kwargs) {
    return this.executeKw(model, method, args, kwargs);
  }
  async searchRead(model, options = {}) {
    const kwargs = {};
    if (options.fields) kwargs["fields"] = options.fields;
    if (options.offset !== void 0) kwargs["offset"] = options.offset;
    if (options.limit !== void 0) kwargs["limit"] = options.limit;
    if (options.order !== void 0) kwargs["order"] = options.order;
    if (options.context) kwargs["context"] = options.context;
    return await this.executeKw(model, "search_read", [options.domain ?? []], kwargs);
  }
  async read(model, ids, fields, kwargs) {
    return await this.executeKw(model, "read", [ids], { ...fields ? { fields } : {}, ...kwargs });
  }
  async search(model, domain, kwargs) {
    return await this.executeKw(model, "search", [domain ?? []], kwargs);
  }
  async searchCount(model, domain, kwargs) {
    return await this.executeKw(model, "search_count", [domain ?? []], kwargs);
  }
  async create(model, values, kwargs) {
    return await this.executeKw(model, "create", [values], kwargs);
  }
  async write(model, ids, values, kwargs) {
    return await this.executeKw(model, "write", [ids, values], kwargs);
  }
  async unlink(model, ids, kwargs) {
    return await this.executeKw(model, "unlink", [ids], kwargs);
  }
  async fieldsGet(model, kwargs) {
    return await this.executeKw(model, "fields_get", [], kwargs);
  }
}
class Json2Transport {
  adapter = "json2";
  credentials;
  constructor(credentials) {
    this.credentials = credentials;
  }
  headers() {
    return {
      authorization: `bearer ${this.credentials.apiKey}`,
      "x-odoo-database": this.credentials.db
    };
  }
  async call(model, method, body = {}) {
    return withRetry(async () => {
      const url = joinUrl(this.credentials.url, `/json/2/${model}/${method}`);
      const { status, body: resBody } = await httpJson(url, { body, headers: this.headers() });
      if (status === 401 || status === 403) {
        throw new OdooError(
          "E_ODOO_AUTH",
          `Odoo rejected API key (HTTP ${status}). On Odoo Online, external API requires a Custom plan; check the API key scope.`,
          { httpStatus: status }
        );
      }
      if (status >= 500) throw new OdooError("E_ODOO_SERVER", `Odoo server error (HTTP ${status})`, { httpStatus: status, cause: resBody });
      if (status >= 400) {
        const msg = redactString(typeof resBody === "string" ? resBody : JSON.stringify(resBody));
        throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}: ${msg}`, { httpStatus: status, cause: resBody });
      }
      return resBody;
    });
  }
  async serverVersion() {
    const web = await fetchWebVersion(this.credentials.url);
    if (web && web.version) return web;
    return { version: "", version_info: [], major: null, raw: null };
  }
  async authenticate() {
    try {
      await this.call("res.users", "search_read", { domain: [["id", "=", 1]], fields: ["id"], limit: 1 });
    } catch (err) {
      if (err instanceof OdooError && err.code === "E_ODOO_AUTH") throw err;
      throw new OdooError("E_ODOO_AUTH", `Odoo JSON-2 authentication failed: ${redactString(String(err))}`, { cause: err });
    }
    return 1;
  }
  callMethod(model, method, args, kwargs) {
    return this.executeKw(model, method, args, kwargs);
  }
  async executeKw(model, method, args, kwargs) {
    const body = { ...kwargs ?? {} };
    if (Array.isArray(args) && args.length > 0) {
      if (method === "read" || method === "write" || method === "unlink") {
        body["ids"] = args[0];
        if (method === "write" && args.length > 1) body["vals"] = args[1];
      } else if (method === "create") {
        body["vals_list"] = Array.isArray(args[0]) ? args[0] : [args[0]];
      } else if (method === "search_read" || method === "search" || method === "search_count") {
        body["domain"] = args[0] ?? [];
      } else if (Array.isArray(args[0]) && args[0].every((x) => typeof x === "number")) {
        body["ids"] = args[0];
      }
    }
    return this.call(model, method, body);
  }
  async searchRead(model, options = {}) {
    const body = {};
    if (options.domain) body["domain"] = options.domain;
    if (options.fields) body["fields"] = options.fields;
    if (options.offset !== void 0) body["offset"] = options.offset;
    if (options.limit !== void 0) body["limit"] = options.limit;
    if (options.order !== void 0) body["order"] = options.order;
    if (options.context) body["context"] = options.context;
    return this.call(model, "search_read", body);
  }
  async read(model, ids, fields, kwargs) {
    return this.call(model, "read", { ids, ...fields ? { fields } : {}, ...kwargs });
  }
  async search(model, domain, kwargs) {
    return this.call(model, "search", { domain: domain ?? [], ...kwargs });
  }
  async searchCount(model, domain, kwargs) {
    return this.call(model, "search_count", { domain: domain ?? [], ...kwargs });
  }
  async create(model, values, kwargs) {
    const vals_list = Array.isArray(values) ? values : [values];
    return this.call(model, "create", { vals_list, ...kwargs });
  }
  async write(model, ids, values, kwargs) {
    return this.call(model, "write", { ids, vals: values, ...kwargs });
  }
  async unlink(model, ids, kwargs) {
    return this.call(model, "unlink", { ids, ...kwargs });
  }
  async fieldsGet(model, kwargs) {
    return this.call(model, "fields_get", { ...kwargs });
  }
}
function escapeXml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function encodeValue(v) {
  if (v === null || v === void 0) return "<value><nil/></value>";
  if (typeof v === "boolean") return `<value><boolean>${v ? "1" : "0"}</boolean></value>`;
  if (typeof v === "number") {
    if (Number.isInteger(v)) return `<value><int>${v}</int></value>`;
    return `<value><double>${v}</double></value>`;
  }
  if (typeof v === "string") return `<value><string>${escapeXml(v)}</string></value>`;
  if (Array.isArray(v)) {
    return `<value><array><data>${v.map(encodeValue).join("")}</data></array></value>`;
  }
  if (v instanceof Date) return `<value><dateTime.iso8601>${v.toISOString()}</dateTime.iso8601></value>`;
  if (typeof v === "object") {
    const members = Object.entries(v).map(([k, val]) => `<member><name>${escapeXml(k)}</name>${encodeValue(val)}</member>`).join("");
    return `<value><struct>${members}</struct></value>`;
  }
  return `<value><string>${escapeXml(String(v))}</string></value>`;
}
function buildMethodCall(method, params) {
  const body = params.map((p) => `<param>${encodeValue(p)}</param>`).join("");
  return `<?xml version="1.0"?><methodCall><methodName>${escapeXml(method)}</methodName><params>${body}</params></methodCall>`;
}
function parseXmlRpcResponse(xml) {
  const trimmed = xml.trim();
  const faultMatch = /<fault>([\s\S]*?)<\/fault>/i.exec(trimmed);
  if (faultMatch) {
    const fault = parseValue(extractInner(faultMatch[1] ?? "", "value"));
    throw new OdooError("E_ODOO_XMLRPC_FAULT", fault.faultString ?? "XML-RPC fault", { cause: fault });
  }
  const paramsMatch = /<params>([\s\S]*?)<\/params>/i.exec(trimmed);
  if (!paramsMatch) return null;
  const paramMatch = /<param>([\s\S]*?)<\/param>/i.exec(paramsMatch[1] ?? "");
  if (!paramMatch) return null;
  return parseValue(extractInner(paramMatch[1] ?? "", "value"));
}
function extractInner(haystack, tag) {
  const openRe = new RegExp(`<${tag}(?:\\s[^>]*)?>`, "i");
  const open = openRe.exec(haystack);
  if (!open) return "";
  const start = open.index + open[0].length;
  const closeTag = `</${tag}>`;
  const lower = haystack.toLowerCase();
  const closeLower = closeTag.toLowerCase();
  let depth = 1;
  let i = start;
  while (i < haystack.length && depth > 0) {
    const nextOpen = lower.indexOf(`<${tag.toLowerCase()}`, i);
    const nextClose = lower.indexOf(closeLower, i);
    if (nextClose === -1) return haystack.slice(start).trim();
    if (nextOpen !== -1 && nextOpen < nextClose && !lower.startsWith(`${tag.toLowerCase()}/`, nextOpen + 1)) {
      const gt = lower.indexOf(">", nextOpen);
      const selfClosing = gt !== -1 && lower.charAt(gt - 1) === "/";
      if (!selfClosing) depth++;
      i = nextOpen + tag.length + 1;
    } else {
      depth--;
      i = nextClose + closeLower.length;
    }
  }
  return haystack.slice(start, i - closeLower.length).trim();
}
function parseValue(inner) {
  const s = inner.trim();
  let m;
  if (m = /^<boolean[^>]*>([\s\S]*?)<\/boolean>/i.exec(s)) return m[1]?.trim() === "1";
  if (m = /^<(int|i4|i8|nil)[^>]*>([\s\S]*?)<\/\1>/i.exec(s)) {
    if (m[1]?.toLowerCase() === "nil") return null;
    return Number(m[2]?.trim() ?? "0");
  }
  if (/^<nil\s*\/?>/i.test(s)) return null;
  if (m = /^<double[^>]*>([\s\S]*?)<\/double>/i.exec(s)) return Number(m[1]?.trim() ?? "0");
  if (m = /^<string[^>]*>([\s\S]*?)<\/string>/i.exec(s)) return unescapeXml(m[1] ?? "");
  if (m = /^<base64[^>]*>([\s\S]*?)<\/base64>/i.exec(s)) return Buffer.from(m[1]?.trim() ?? "", "base64").toString("utf8");
  if (m = /^<dateTime\.iso8601[^>]*>([\s\S]*?)<\/dateTime\.iso8601>/i.exec(s)) return m[1]?.trim() ?? null;
  if (m = /^<array[^>]*>([\s\S]*?)<\/array>/i.exec(s)) {
    const data = extractInner(m[1] ?? "", "data");
    return splitValues(data).map((v) => parseValue(extractInner(v, "value")));
  }
  if (m = /^<struct[^>]*>([\s\S]*?)<\/struct>/i.exec(s)) {
    const out = {};
    const memberRe = /<member>([\s\S]*?)<\/member>/gi;
    let mm;
    const body = m[1] ?? "";
    while (mm = memberRe.exec(body)) {
      const name = unescapeXml(extractInner(mm[1] ?? "", "name"));
      const valInner = extractInner(mm[1] ?? "", "value");
      out[name] = parseValue(valInner);
    }
    return out;
  }
  return unescapeXml(s);
}
function splitValues(data) {
  const out = [];
  const lower = data.toLowerCase();
  let pos = 0;
  while (pos < data.length) {
    const start = lower.indexOf("<value", pos);
    if (start === -1) break;
    const inner = extractInner(data.slice(start), "value");
    const openTagEnd = data.indexOf(">", start);
    if (openTagEnd === -1) break;
    const fullLen = openTagEnd - start + 1 + inner.length + "</value>".length;
    out.push(data.slice(start, start + fullLen));
    pos = start + fullLen;
  }
  return out;
}
function unescapeXml(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
const DEFAULT_TIMEOUT_MS = 3e4;
class XmlRpcTransport {
  adapter = "xmlrpc";
  credentials;
  uid = null;
  constructor(credentials) {
    this.credentials = credentials;
  }
  async callRpc(service, method, params) {
    return withRetry(() => this.callRpcOnce(service, method, params));
  }
  async callRpcOnce(service, method, params) {
    const url = joinUrl(this.credentials.url, `/xmlrpc/2/${service}`);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    let text;
    let status = 0;
    try {
      const res = await safeFetch(url, {
        method: "POST",
        headers: { "content-type": "text/xml", "user-agent": "shopify-odoo-connector/0.0.0" },
        body: buildMethodCall(method, params),
        signal: controller.signal
      });
      status = res.status;
      text = await res.text();
    } catch (err) {
      if (err instanceof OdooError && err.code === "E_ODOO_SSRF_BLOCKED") throw err;
      const isAbort = err instanceof Error && err.name === "AbortError";
      throw new OdooError(isAbort ? "E_ODOO_TIMEOUT" : "E_ODOO_UNREACHABLE", `Odoo XML-RPC failed: ${redactString(String(err))}`, { cause: err });
    } finally {
      clearTimeout(timeout);
    }
    if (status === 401 || status === 403) throw new OdooError("E_ODOO_AUTH", `Odoo rejected credentials (HTTP ${status})`, { httpStatus: status });
    if (status >= 500) throw new OdooError("E_ODOO_SERVER", `Odoo server error (HTTP ${status})`, { httpStatus: status });
    if (status >= 400) throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}`, { httpStatus: status, cause: text });
    try {
      return parseXmlRpcResponse(text);
    } catch (err) {
      if (err instanceof OdooError && err.code === "E_ODOO_XMLRPC_FAULT") {
        const msg = err.message;
        const isAuth = /authentication|AccessDenied|access denied|Session expired/i.test(msg);
        throw new OdooError(isAuth ? "E_ODOO_AUTH" : "E_ODOO_XMLRPC_FAULT", redactString(msg), { cause: err.cause });
      }
      throw err;
    }
  }
  async serverVersion() {
    const web = await fetchWebVersion(this.credentials.url);
    if (web && web.version) return web;
    const raw = await this.callRpc("common", "version", []);
    return normalizeRpcVersion(raw);
  }
  async authenticate() {
    const { db, username, apiKey } = this.credentials;
    const uid = await this.callRpc("common", "authenticate", [db, username, apiKey, {}]);
    if (uid === false || typeof uid !== "number") throw new OdooError("E_ODOO_AUTH", "Odoo authentication failed (check db, username, API key)");
    this.uid = uid;
    return uid;
  }
  async ensureUid() {
    if (this.uid === null) await this.authenticate();
    return this.uid;
  }
  async executeKw(model, method, args, kwargs) {
    const uid = await this.ensureUid();
    const { db, apiKey } = this.credentials;
    return this.callRpc("object", "execute_kw", [db, uid, apiKey, model, method, args, kwargs ?? {}]);
  }
  callMethod(model, method, args, kwargs) {
    return this.executeKw(model, method, args, kwargs);
  }
  async searchRead(model, options = {}) {
    const kwargs = {};
    if (options.fields) kwargs["fields"] = options.fields;
    if (options.offset !== void 0) kwargs["offset"] = options.offset;
    if (options.limit !== void 0) kwargs["limit"] = options.limit;
    if (options.order !== void 0) kwargs["order"] = options.order;
    if (options.context) kwargs["context"] = options.context;
    return await this.executeKw(model, "search_read", [options.domain ?? []], kwargs);
  }
  async read(model, ids, fields, kwargs) {
    return await this.executeKw(model, "read", [ids], { ...fields ? { fields } : {}, ...kwargs });
  }
  async search(model, domain, kwargs) {
    return await this.executeKw(model, "search", [domain ?? []], kwargs);
  }
  async searchCount(model, domain, kwargs) {
    return await this.executeKw(model, "search_count", [domain ?? []], kwargs);
  }
  async create(model, values, kwargs) {
    return await this.executeKw(model, "create", [values], kwargs);
  }
  async write(model, ids, values, kwargs) {
    return await this.executeKw(model, "write", [ids, values], kwargs);
  }
  async unlink(model, ids, kwargs) {
    return await this.executeKw(model, "unlink", [ids], kwargs);
  }
  async fieldsGet(model, kwargs) {
    return await this.executeKw(model, "fields_get", [], kwargs);
  }
}
function chooseAdapter(major, preferred) {
  if (major !== null && major >= 19) return "json2";
  return "jsonrpc";
}
function makeTransport(credentials, adapter) {
  switch (adapter) {
    case "json2":
      return new Json2Transport(credentials);
    case "xmlrpc":
      return new XmlRpcTransport(credentials);
    case "jsonrpc":
    default:
      return new JsonRpcTransport(credentials);
  }
}
async function connect(credentials, preferredAdapter) {
  const probe = new JsonRpcTransport(credentials);
  const version = await probe.serverVersion();
  const major = version.major ?? majorFromVersionString(version.version);
  const adapter = chooseAdapter(major);
  const transport = makeTransport(credentials, adapter);
  const edition = detectEdition(version);
  const base = { version: version.version, major, edition, adapter };
  try {
    await transport.authenticate();
  } catch (err) {
    const capabilities2 = {
      ...base,
      externalApiAvailable: false,
      notes: [err instanceof Error ? err.message : String(err)]
    };
    return { transport, capabilities: capabilities2 };
  }
  const { detectCapabilities: detectCapabilities2 } = await Promise.resolve().then(() => capabilities);
  const capabilities$1 = await detectCapabilities2(transport, base);
  return { transport, capabilities: capabilities$1 };
}
function detectEdition(version) {
  const s = JSON.stringify(version.raw ?? version).toLowerCase();
  if (s.includes("enterprise")) return "enterprise";
  if (s.includes("community")) return "community";
  return "unknown";
}
function hasEnterprise(cap) {
  return cap.enterprise === true || cap.edition === "enterprise";
}
function requiresEnterprise(cap) {
  return !hasEnterprise(cap);
}
const ENTERPRISE_MODULES = ["account_accountant", "web_enterprise", "sale_enterprise", "stock_enterprise", "mrp_enterprise", "website_enterprise", "helpdesk", "sale_subscription"];
async function detectCapabilities(transport, base) {
  const notes = [];
  let modules = [];
  let enterprise = base.edition === "enterprise";
  let multiCompany = false;
  let warehouses = [];
  let currencies = [];
  try {
    const rows = await transport.searchRead("ir.module.module", { domain: [["state", "=", "installed"]], fields: ["name"], limit: 5e3 });
    modules = rows.map((r) => String(r["name"] ?? "")).filter(Boolean);
    if (modules.some((m) => ENTERPRISE_MODULES.includes(m))) enterprise = true;
  } catch (err) {
    notes.push(`modules: ${errMsg(err)}`);
  }
  try {
    const companies = await transport.searchRead("res.company", { fields: ["name"], limit: 500 });
    multiCompany = companies.length > 1;
  } catch (err) {
    notes.push(`res.company: ${errMsg(err)}`);
  }
  try {
    const wh = await transport.searchRead("stock.warehouse", { fields: ["name"], limit: 500 });
    warehouses = wh.map((r) => String(r["name"] ?? "")).filter(Boolean);
  } catch (err) {
    notes.push(`stock.warehouse (module 'stock' may be missing): ${errMsg(err)}`);
  }
  try {
    const cur = await transport.searchRead("res.currency", { domain: [["active", "=", true]], fields: ["name"], limit: 500 });
    currencies = cur.map((r) => String(r["name"] ?? "")).filter(Boolean);
  } catch (err) {
    notes.push(`res.currency: ${errMsg(err)}`);
  }
  return { ...base, externalApiAvailable: true, enterprise, modules, multiCompany, warehouses, currencies, notes };
}
function errMsg(err) {
  return err instanceof Error ? err.message : String(err);
}
const capabilities = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  detectCapabilities,
  hasEnterprise,
  requiresEnterprise
}, Symbol.toStringTag, { value: "Module" }));
function diagnoseOdooError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  const code = err instanceof OdooError ? err.code : inferCode(raw);
  switch (code) {
    case "E_ODOO_AUTH":
      return { code, category: "connection", userMessage: "Odoo credentials rejected.", fix: "Re-enter API key; check db/username; on Odoo Online external API needs a Custom plan; rotate key.", retryable: false };
    case "E_ODOO_API_BLOCKED":
      return { code, category: "connection", userMessage: "Odoo Online API access requires the Custom plan.", fix: "Upgrade Odoo Online plan or use self-hosted/Odoo.sh.", retryable: false };
    case "E_ODOO_WRONG_DB":
      return { code, category: "connection", userMessage: "Odoo database not found.", fix: "Correct the database name.", retryable: false };
    case "E_ODOO_UNREACHABLE":
      return { code, category: "connection", userMessage: "Can't reach Odoo. Check URL.", fix: "Check URL/hosting/firewall; SSRF-safe retry.", retryable: true };
    case "E_ODOO_TIMEOUT":
      return { code, category: "connection", userMessage: "Odoo timed out.", fix: "Retry with backoff; check Odoo load.", retryable: true };
    case "E_ODOO_SERVER":
      return { code, category: "odoo", userMessage: "Odoo server error.", fix: "Retry; classify LockNotAvailable/deadlock transient (§22.11); check Odoo logs.", retryable: true };
    case "E_ODOO_LOCK":
      return { code, category: "sync", userMessage: "Odoo busy.", fix: "Short-jitter retry ≤5; avoid concurrent cron writes.", retryable: true };
    case "E_ODOO_RPC":
      return { code, category: "odoo", userMessage: "Odoo RPC error.", fix: "Inspect detail; verify execute_kw args.", retryable: false };
    case "E_ODOO_XMLRPC_FAULT":
      return { code, category: "odoo", userMessage: "Odoo XML-RPC fault.", fix: "Map fault code.", retryable: false };
    case "E_ODOO_HTTP":
      return { code, category: "odoo", userMessage: "Odoo HTTP error.", fix: "Check status.", retryable: false };
    case "E_ODOO_RIGHTS":
      return { code, category: "capability", userMessage: "Odoo user lacks rights.", fix: "Grant access group.", retryable: false };
    case "E_ODOO_MODULE_MISSING":
      return { code, category: "capability", userMessage: "Required Odoo module not installed.", fix: "Install module / disable feature.", retryable: false };
    case "E_ODOO_EDITION":
      return { code, category: "capability", userMessage: "Feature requires Odoo Enterprise.", fix: "Use Enterprise or disable feature.", retryable: false };
    case "E_ODOO_CONFIG":
      return { code, category: "connection", userMessage: "Incomplete Odoo connection.", fix: "Complete /connection.", retryable: false };
    default:
      return { code, category: "odoo", userMessage: "Odoo error.", fix: "See detail; retry if transient.", retryable: false };
  }
}
function inferCode(msg) {
  const m = msg.toLowerCase();
  if (/e_odoo_[a-z_]+/.test(msg)) return msg.match(/E_ODOO_[A-Z_]+/)?.[0] ?? "E_ODOO_UNKNOWN";
  if (/authentication|access denied|accessdenied|invalid api key|unauthor/i.test(msg)) return "E_ODOO_AUTH";
  if (/database.*not.*exist|unknown database|wrong db/i.test(m)) return "E_ODOO_WRONG_DB";
  if (/locknotavailable|deadlock/i.test(m)) return "E_ODOO_LOCK";
  if (/timeout|timed out/i.test(m)) return "E_ODOO_TIMEOUT";
  if (/unreachable|econnrefused|enotfound|network/i.test(m)) return "E_ODOO_UNREACHABLE";
  if (/custom plan|external api/i.test(m)) return "E_ODOO_API_BLOCKED";
  return "E_ODOO_UNKNOWN";
}
const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;
const VERSION = 1;
function b64(b) {
  return b.toString("base64");
}
function unb64(s) {
  return Buffer.from(s, "base64");
}
function envSalt() {
  return process.env["ENCRYPTION_KEY_SALT"] ?? "";
}
function scryptSalt(kid, envSaltValue) {
  return `shopify-odoo-connector:${kid}:${envSaltValue}`;
}
function keyFromMaterial(material, kid = "k1") {
  const trimmed = material.trim();
  let key;
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed)) {
    const raw = unb64(trimmed);
    key = raw.length === KEY_LEN ? raw : scryptSync(trimmed, scryptSalt(kid, envSalt()), KEY_LEN);
  } else {
    key = scryptSync(trimmed, scryptSalt(kid, envSalt()), KEY_LEN);
  }
  return { kid, key };
}
class EnvelopeCipher {
  keys = /* @__PURE__ */ new Map();
  activeKid;
  constructor(keys, activeKid) {
    const list = Array.isArray(keys) ? keys : [keys];
    if (list.length === 0) throw new Error("EnvelopeCipher requires at least one key");
    for (const k of list) this.keys.set(k.kid, k.key);
    this.activeKid = activeKid ?? list[list.length - 1].kid;
  }
  static fromEnv(env = process.env) {
    const material = env["ENCRYPTION_MASTER_KEY"];
    if (!material) throw new Error("E_CRYPTO_NO_KEY: ENCRYPTION_MASTER_KEY not set");
    const active = keyFromMaterial(material, env["ENCRYPTION_KEY_ID"] ?? "k1");
    const keys = [active];
    const previous = env["ENCRYPTION_MASTER_KEY_PREVIOUS"];
    if (previous) keys.unshift(keyFromMaterial(previous, env["ENCRYPTION_KEY_ID_PREVIOUS"] ?? "k0"));
    return new EnvelopeCipher(keys, active.kid);
  }
  encrypt(plaintext) {
    const key = this.keys.get(this.activeKid);
    const iv = randomBytes(IV_LEN);
    const cipher = createCipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
    const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    const env = { v: VERSION, kid: this.activeKid, iv: b64(iv), tag: b64(tag), ct: b64(ct) };
    return Buffer.from(JSON.stringify(env), "utf8").toString("base64");
  }
  decrypt(token) {
    let env;
    try {
      env = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    } catch {
      throw new Error("E_CRYPTO_MALFORMED");
    }
    const key = this.keys.get(env.kid);
    if (!key) throw new Error("E_CRYPTO_UNKNOWN_KEY");
    try {
      const decipher = createDecipheriv(ALGO, key, unb64(env.iv), { authTagLength: TAG_LEN });
      decipher.setAuthTag(unb64(env.tag));
      return Buffer.concat([decipher.update(unb64(env.ct)), decipher.final()]).toString("utf8");
    } catch {
      throw new Error("E_CRYPTO_AUTH_FAILED");
    }
  }
  rewrap(token) {
    return this.encrypt(this.decrypt(token));
  }
}
function cipherFromEnv(env = process.env) {
  const material = env["ENCRYPTION_MASTER_KEY"];
  if (!material) throw new Error("E_CRYPTO_NO_KEY: ENCRYPTION_MASTER_KEY not set");
  return new EnvelopeCipher(keyFromMaterial(material, env["ENCRYPTION_KEY_ID"] ?? "k1"), env["ENCRYPTION_KEY_ID"] ?? "k1");
}
function encryptOdooCredentials(creds, env = process.env) {
  const c = cipherFromEnv(env);
  return {
    shopId: creds.shopId,
    url: creds.url,
    db: creds.db,
    username: creds.username,
    apiKeyEnc: c.encrypt(creds.apiKey)
  };
}
function decryptOdooCredentials(stored, env = process.env) {
  const c = cipherFromEnv(env);
  return {
    shopId: stored.shopId,
    url: stored.url,
    db: stored.db,
    username: stored.username,
    apiKey: c.decrypt(stored.apiKeyEnc)
  };
}
function decryptBridgeSecret(bridgeSecretEnc, env = process.env) {
  return cipherFromEnv(env).decrypt(bridgeSecretEnc);
}
function isObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function odooModelFor(entityType) {
  switch (entityType) {
    case "product":
      return "product.template";
    case "inventory":
      return "stock.quant";
    case "customer":
      return "res.partner";
    case "order":
      return "sale.order";
    case "fulfillment":
      return "stock.picking";
    case "refund":
      return "sale.order";
    case "payout":
      return "account.move";
    case "metafield":
      return "ir.model";
    case "metaobject":
      return "ir.model";
    case "b2b_company":
      return "res.partner";
    case "lot":
      return "stock.lot";
    case "crm_lead":
      return "crm.lead";
    default:
      return "unknown";
  }
}
async function recordSyncJobPending(input) {
  const data = {
    shopId: input.shopId,
    entityType: input.entityType,
    entityId: input.entityId,
    direction: input.direction,
    status: "pending",
    source: input.source ?? "webhook",
    idempotencyKey: input.idempotencyKey,
    payload: isObject(input.payload) ? input.payload : {}
  };
  const existing = await prisma.syncJob.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { id: existing.id };
  const job = await prisma.syncJob.create({ data });
  return { id: job.id };
}
async function upsertEntityLink(input) {
  const odooModel = input.odooModel ?? odooModelFor(input.entityType);
  const existing = await prisma.entityLink.findUnique({
    where: { shopId_entityType_shopifyId: { shopId: input.shopId, entityType: input.entityType, shopifyId: input.shopifyId } }
  });
  const status = input.status ?? (existing?.status === "ok" ? "ok" : "pending");
  if (existing) {
    await prisma.entityLink.update({
      where: { id: existing.id },
      data: {
        status,
        lastSyncedAt: /* @__PURE__ */ new Date(),
        ...input.odooModel ? { odooModel } : {},
        ...input.odooId != null ? { odooId: input.odooId, shopifyGid: input.shopifyId } : {},
        ...input.lastWrittenBy ? { lastWrittenBy: input.lastWrittenBy } : {}
      }
    });
    return;
  }
  await prisma.entityLink.create({
    data: {
      shopId: input.shopId,
      entityType: input.entityType,
      shopifyId: input.shopifyId,
      shopifyGid: input.shopifyId,
      odooModel,
      odooId: input.odooId ?? input.shopifyId,
      status,
      lastSyncedAt: /* @__PURE__ */ new Date(),
      ...input.lastWrittenBy ? { lastWrittenBy: input.lastWrittenBy } : {}
    }
  });
}
async function enqueueSyncJob(input) {
  const { getSyncQueue: getSyncQueue2 } = await Promise.resolve().then(() => webhooks_runtime_server);
  const rec = await recordSyncJobPending({
    shopId: input.shopId,
    entityType: input.entityType,
    entityId: input.entityId,
    direction: input.direction,
    source: input.source,
    idempotencyKey: input.idempotencyKey,
    payload: input.payload ?? {}
  });
  const q = await getSyncQueue2();
  const body = {
    source: input.source,
    entityType: input.entityType,
    entityId: input.entityId,
    direction: input.direction,
    payload: input.payload ?? {},
    syncJobId: rec.id,
    ...input.topic ? { topic: input.topic } : {},
    ...input.webhookId ? { webhookId: input.webhookId } : {},
    ...input.operation ? { operation: input.operation } : {},
    ...input.dryRun ? { dryRun: true } : {}
  };
  const queueJobId = await q.enqueue({ shopId: input.shopId, body, serializationKey: `${input.shopId}:${input.entityType}:${input.entityId}` });
  return { syncJobId: rec.id, queueJobId };
}
class PrismaBridgeReplayStore {
  async seen(nonceKey) {
    const found = await prisma.webhookEvent.findUnique({ where: { scopedDedupeKey: `bridge:${nonceKey}` } });
    return found !== null;
  }
  async remember(nonceKey, _ttlMs) {
    const [shopId, nonce] = splitKey(nonceKey);
    try {
      await prisma.webhookEvent.create({
        data: { scopedDedupeKey: `bridge:${nonceKey}`, shopId, topic: "bridge", webhookId: nonce, rawBody: "" }
      });
    } catch {
    }
  }
}
function splitKey(nonceKey) {
  const idx = nonceKey.indexOf(":");
  if (idx === -1) return [nonceKey, ""];
  return [nonceKey.slice(0, idx), nonceKey.slice(idx + 1)];
}
const replayStore = new PrismaBridgeReplayStore();
const BRIDGE_HEADERS = {
  shop: "x-shopify-bridge-shop",
  timestamp: "x-shopify-bridge-timestamp",
  nonce: "x-shopify-bridge-nonce",
  signature: "x-shopify-bridge-signature"
};
const action$d = async ({
  request
}) => {
  if (request.method !== "POST") return json$2({
    error: "E_BRIDGE_METHOD"
  }, 405);
  const rawBody = await request.text();
  const h = request.headers;
  const shopId = h.get(BRIDGE_HEADERS.shop);
  const timestamp = h.get(BRIDGE_HEADERS.timestamp);
  const nonce = h.get(BRIDGE_HEADERS.nonce);
  const signature = h.get(BRIDGE_HEADERS.signature);
  const resolveSecret = async (sid) => {
    const conn = await prisma.odooConnection.findFirst({
      where: {
        shopId: sid,
        bridgeSecretEnc: {
          not: null
        }
      },
      orderBy: {
        updatedAt: "desc"
      }
    });
    if (!conn?.bridgeSecretEnc) return null;
    try {
      return decryptBridgeSecret(conn.bridgeSecretEnc);
    } catch {
      return null;
    }
  };
  const result = await verifyBridgePush({
    shopId,
    timestamp,
    nonce,
    signature,
    rawBody,
    resolveSecret,
    replayStore
  });
  if (!result.ok || !result.event) {
    const failure = result.failure ?? "malformed";
    return json$2({
      error: `E_BRIDGE_${failure.toUpperCase()}`,
      failure
    }, statusFor(failure));
  }
  const event = result.event;
  const entityType = bridgeModelToEntityType(event.model);
  if (!entityType) {
    return json$2({
      ok: true,
      ignored: true,
      model: event.model
    }, 202);
  }
  const operation = bridgeActionToOperation(event.action);
  const entityId = event.xShopifyId && event.xShopifyId.trim() !== "" ? event.xShopifyId : `odoo:${event.model}:${event.odooId}`;
  try {
    await enqueueSyncJob({
      shopId: event.shopId,
      entityType,
      entityId,
      direction: "odoo_to_shopify",
      source: "webhook",
      operation,
      topic: `bridge.${event.model}.${event.action}`,
      webhookId: `bridge:${event.model}:${event.odooId}:${event.action}:${event.occurredAt ?? timestamp ?? ""}`,
      payload: {
        bridge: true,
        model: event.model,
        odooId: event.odooId,
        action: event.action,
        xShopifyId: event.xShopifyId ?? null,
        companyId: event.companyId ?? null,
        changedFields: event.changedFields ?? [],
        // snapshot is a hint only; handler re-reads Odoo source-of-truth
        hint: event.payload ?? null
      },
      // idempotency: same event redelivered → same key (also replay-protected upstream)
      idempotencyKey: `bridge:${event.shopId}:${event.model}:${event.odooId}:${event.action}:${event.occurredAt ?? ""}`
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json$2({
      error: "E_BRIDGE_ENQUEUE_FAILED",
      message: msg
    }, 500);
  }
  return json$2({
    ok: true,
    entityType,
    operation,
    entityId
  }, 200);
};
function statusFor(failure) {
  switch (failure) {
    case "unknown_shop":
      return 404;
    case "missing_secret":
      return 503;
    case "unknown_model":
      return 202;
    case "malformed":
      return 400;
    case "missing_shop":
    case "missing_signature":
    case "missing_timestamp":
    case "missing_nonce":
    case "bad_signature":
    case "stale_timestamp":
    case "replayed_nonce":
    default:
      return 401;
  }
}
function json$2(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json"
    }
  });
}
const route6 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$d
}, Symbol.toStringTag, { value: "Module" }));
const loader$i = async (_args) => {
  return json$1({
    status: "ok",
    api: "v1",
    ts: (/* @__PURE__ */ new Date()).toISOString()
  }, 200);
};
function json$1(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json"
    }
  });
}
const route7 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$i
}, Symbol.toStringTag, { value: "Module" }));
const loader$h = async ({
  request
}) => {
  try {
    const key = await requireApiKey(request, {
      requiredScope: "read"
    });
    const shopId = key.shopId;
    const [pending, failed, links] = await Promise.all([prisma.syncJob.count({
      where: {
        shopId,
        status: "pending"
      }
    }), prisma.syncJob.count({
      where: {
        shopId,
        status: "failed"
      }
    }), prisma.entityLink.count({
      where: {
        shopId
      }
    })]);
    return json({
      shopId,
      status: "ok",
      queue: {
        pending,
        failed
      },
      entityLinks: links,
      // no billing; app is totally free (D-011)
      billing: null
    }, 200);
  } catch (err) {
    if (err instanceof ApiKeyError) return json({
      error: err.message,
      failure: err.failure
    }, err.httpStatus);
    return json({
      error: "E_API_INTERNAL"
    }, 500);
  }
};
function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json"
    }
  });
}
const route8 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$h
}, Symbol.toStringTag, { value: "Module" }));
function computeBackoffMs(attempt, baseMs, maxMs) {
  const exp = Math.min(attempt, 16);
  const raw = baseMs * 2 ** exp;
  return Math.min(maxMs, raw);
}
function newId$1() {
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
class InMemoryJobQueue {
  pending = /* @__PURE__ */ new Map();
  inFlight = /* @__PURE__ */ new Map();
  deadLetter = [];
  activeSerializationKeys = /* @__PURE__ */ new Set();
  defaultMaxAttempts;
  baseBackoffMs;
  maxBackoffMs;
  constructor(opts) {
    this.defaultMaxAttempts = opts?.defaultMaxAttempts ?? 5;
    this.baseBackoffMs = opts?.baseBackoffMs ?? 1e3;
    this.maxBackoffMs = opts?.maxBackoffMs ?? 6e4;
  }
  async enqueue(input) {
    const shopId = assertShopId(input.shopId);
    const id = newId$1();
    const runAfterMs = input.runAfter?.getTime() ?? Date.now();
    const job = {
      id,
      shopId,
      body: input.body,
      attempts: 0,
      runAfterMs,
      serializationKey: input.serializationKey ?? shopId
    };
    this.pending.set(id, job);
    return id;
  }
  async dequeue() {
    const now = Date.now();
    const ready = [...this.pending.values()].filter((j) => j.runAfterMs <= now).filter((j) => !this.activeSerializationKeys.has(j.serializationKey)).sort((a, b) => a.runAfterMs - b.runAfterMs);
    const job = ready[0];
    if (!job) return null;
    this.pending.delete(job.id);
    this.inFlight.set(job.id, job);
    this.activeSerializationKeys.add(job.serializationKey);
    return job;
  }
  async ack(id) {
    const job = this.inFlight.get(id);
    if (!job) return;
    this.inFlight.delete(id);
    this.activeSerializationKeys.delete(job.serializationKey);
  }
  async nack(id, opts) {
    const job = this.inFlight.get(id);
    if (!job) return "dead";
    this.inFlight.delete(id);
    this.activeSerializationKeys.delete(job.serializationKey);
    const maxAttempts = opts?.maxAttempts ?? this.defaultMaxAttempts;
    const nextAttempts = job.attempts + 1;
    const failed = { ...job, attempts: nextAttempts };
    if (nextAttempts >= maxAttempts) {
      this.deadLetter.push(failed);
      return "dead";
    }
    const delay = computeBackoffMs(nextAttempts, this.baseBackoffMs, this.maxBackoffMs);
    failed.runAfterMs = Date.now() + delay;
    this.pending.set(failed.id, failed);
    return "retry";
  }
  async peekDeadLetter() {
    return [...this.deadLetter];
  }
  async size() {
    return this.pending.size + this.inFlight.size;
  }
}
function parseJob(raw) {
  return JSON.parse(raw);
}
function serializeJob(job) {
  return JSON.stringify(job);
}
function newId() {
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
const KEY_READY = "soc:queue:ready";
const KEY_DELAYED = "soc:queue:delayed";
const KEY_DEAD = "soc:queue:dead";
const KEY_INFLIGHT = "soc:queue:inflight";
const KEY_LOCK_PREFIX = "soc:queue:lock:";
class RedisJobQueue {
  redis;
  defaultMaxAttempts;
  baseBackoffMs;
  maxBackoffMs;
  lockTtlMs = 12e4;
  constructor(redis, opts) {
    this.redis = redis;
    this.defaultMaxAttempts = opts?.defaultMaxAttempts ?? 5;
    this.baseBackoffMs = opts?.baseBackoffMs ?? 1e3;
    this.maxBackoffMs = opts?.maxBackoffMs ?? 6e4;
  }
  lockKey(serializationKey) {
    return `${KEY_LOCK_PREFIX}${serializationKey}`;
  }
  async promoteDelayed(now) {
    const due = await this.redis.zrangebyscore(KEY_DELAYED, 0, now);
    for (const raw of due) {
      await this.redis.zrem(KEY_DELAYED, raw);
      await this.redis.lpush(KEY_READY, raw);
    }
  }
  async enqueue(input) {
    const shopId = assertShopId(input.shopId);
    const id = newId();
    const runAfterMs = input.runAfter?.getTime() ?? Date.now();
    const job = {
      id,
      shopId,
      body: input.body,
      attempts: 0,
      runAfterMs,
      serializationKey: input.serializationKey ?? shopId
    };
    const raw = serializeJob(job);
    const now = Date.now();
    if (runAfterMs > now) {
      await this.redis.zadd(KEY_DELAYED, runAfterMs, raw);
    } else {
      await this.redis.lpush(KEY_READY, raw);
    }
    return id;
  }
  async dequeue() {
    const now = Date.now();
    await this.promoteDelayed(now);
    for (let i = 0; i < 32; i++) {
      const raw = await this.redis.rpop(KEY_READY);
      if (!raw) return null;
      const job = parseJob(raw);
      const lock = await this.redis.set(this.lockKey(job.serializationKey), job.id, "PX", this.lockTtlMs, "NX");
      if (lock === "OK") {
        await this.redis.hset(KEY_INFLIGHT, job.id, raw);
        return job;
      }
      await this.redis.lpush(KEY_READY, raw);
    }
    return null;
  }
  async ack(id) {
    const raw = await this.redis.hget(KEY_INFLIGHT, id);
    if (!raw) return;
    const job = parseJob(raw);
    await this.redis.hdel(KEY_INFLIGHT, id);
    await this.redis.del(this.lockKey(job.serializationKey));
  }
  async nack(id, opts) {
    const raw = await this.redis.hget(KEY_INFLIGHT, id);
    if (!raw) return "dead";
    const job = parseJob(raw);
    await this.redis.hdel(KEY_INFLIGHT, id);
    await this.redis.del(this.lockKey(job.serializationKey));
    const maxAttempts = opts?.maxAttempts ?? this.defaultMaxAttempts;
    const nextAttempts = job.attempts + 1;
    const failed = { ...job, attempts: nextAttempts };
    if (nextAttempts >= maxAttempts) {
      await this.redis.lpush(KEY_DEAD, serializeJob(failed));
      return "dead";
    }
    const delay = computeBackoffMs(nextAttempts, this.baseBackoffMs, this.maxBackoffMs);
    failed.runAfterMs = Date.now() + delay;
    const payload = serializeJob(failed);
    await this.redis.zadd(KEY_DELAYED, failed.runAfterMs, payload);
    return "retry";
  }
  async peekDeadLetter() {
    const rows = await this.redis.lrange(KEY_DEAD, 0, -1);
    return rows.map((r) => parseJob(r));
  }
  async size() {
    const ready = await this.redis.llen(KEY_READY);
    return ready;
  }
}
async function connectRedisQueue(redisUrl, opts) {
  const client = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
  await client.connect();
  const adapter = {
    lpush: (key, value) => client.lpush(key, value),
    rpop: (key) => client.rpop(key),
    zadd: (key, score, member) => client.zadd(key, score, member),
    zrangebyscore: (key, min, max) => client.zrangebyscore(key, min, max),
    zrem: (key, member) => client.zrem(key, member),
    set: (key, value, mode, ttl, flag) => client.set(key, value, mode, ttl, flag),
    del: (key) => client.del(key),
    hset: (key, field, value) => client.hset(key, field, value),
    hget: (key, field) => client.hget(key, field),
    hdel: (key, field) => client.hdel(key, field),
    lrange: (key, start, stop) => client.lrange(key, start, stop),
    llen: (key) => client.llen(key)
  };
  return new RedisJobQueue(adapter, opts);
}
async function createJobQueue(opts) {
  const redisUrl = opts?.redisUrl ?? process.env["REDIS_URL"];
  const backend = opts?.backend ?? (redisUrl ? "redis" : "memory");
  if (backend === "redis") {
    if (!redisUrl) {
      throw new Error("REDIS_URL required for redis queue backend");
    }
    return connectRedisQueue(redisUrl, opts);
  }
  return new InMemoryJobQueue(opts);
}
const PRISMA_UNIQUE_VIOLATION = "P2002";
function eventKeyFromScoped(scopedDedupeKey, shopId) {
  return scopedDedupeKey.startsWith(`${shopId}:`) ? scopedDedupeKey.slice(shopId.length + 1) : scopedDedupeKey;
}
const postgresDedupe = {
  async seenOrRecord(scopedDedupeKey, topic, shopId) {
    try {
      await prisma.webhookEvent.create({
        data: {
          scopedDedupeKey,
          shopId,
          topic,
          webhookId: eventKeyFromScoped(scopedDedupeKey, shopId),
          rawBody: ""
        }
      });
      return false;
    } catch (err) {
      if (isUniqueViolation(err)) return true;
      throw err;
    }
  }
};
const memoryDedupe = postgresDedupe;
function isUniqueViolation(err) {
  return typeof err === "object" && err !== null && "code" in err && err.code === PRISMA_UNIQUE_VIOLATION;
}
const memorySink = {
  async persist(event) {
    try {
      await prisma.webhookEvent.create({
        data: {
          scopedDedupeKey: `${event.shopId}:${event.webhookId}`,
          shopId: event.shopId,
          topic: event.topic,
          webhookId: event.webhookId,
          rawBody: event.rawBody,
          receivedAt: new Date(event.receivedAt)
        }
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
};
let queuePromise = null;
function getSyncQueue() {
  if (!queuePromise) queuePromise = createJobQueue({ backend: process.env.REDIS_URL ? "redis" : "memory" });
  return queuePromise;
}
const memoryQueue = {
  async enqueue(job) {
    const q = await getSyncQueue();
    await q.enqueue({ shopId: job.shopId, body: { ...job }, serializationKey: `${job.shopId}:${job.topic}:${job.webhookId}` });
  }
};
async function enqueueSyncWebhook(input) {
  const q = await getSyncQueue();
  const scopedDedupeKey = `${input.shopId}:${input.webhookId}`;
  const already = await postgresDedupe.seenOrRecord(scopedDedupeKey, input.topic, input.shopId);
  if (already) return null;
  return enqueueWebhookJob(q, input);
}
const webhooks_runtime_server = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  enqueueSyncWebhook,
  getSyncQueue,
  memoryDedupe,
  memoryQueue,
  memorySink,
  postgresDedupe
}, Symbol.toStringTag, { value: "Module" }));
const action$c = async ({
  request
}) => {
  const {
    shop,
    topic,
    payload,
    webhookId
  } = await authenticate.webhook(request);
  const rawTopic = String(topic);
  if (entityTypeForTopic(rawTopic)) {
    await enqueueSyncWebhook({
      shopId: shop,
      topic: rawTopic,
      payload: payload ?? {},
      webhookId: String(webhookId ?? `${rawTopic}:${shop}:${Date.now()}`)
    });
  }
  return new Response(null, {
    status: 200
  });
};
const route9 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$c
}, Symbol.toStringTag, { value: "Module" }));
const loader$g = ({
  request
}) => {
  const url = new URL(request.url);
  const search = url.searchParams.toString();
  throw redirect(search ? `/app?${search}` : "/app");
};
const route10 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$g
}, Symbol.toStringTag, { value: "Module" }));
const loader$f = async ({
  request
}) => {
  await authenticate.admin(request);
  return null;
};
const headers$d = (headersArgs) => {
  return boundary.headers(headersArgs);
};
const route11 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  headers: headers$d,
  loader: loader$f
}, Symbol.toStringTag, { value: "Module" }));
const en = {
  "nav.dashboard": "Dashboard",
  "nav.connection": "Connection",
  "nav.settings": "Settings",
  "nav.mappings": "Mappings",
  "nav.audit": "Audit",
  "nav.status": "Status",
  "nav.records": "Records",
  "nav.logs": "Logs",
  "nav.imports": "Imports",
  "nav.matching": "Matching",
  "nav.rules": "Rules",
  "nav.conflicts": "Conflicts",
  "nav.setup": "Setup",
  "nav.sync": "Sync",
  "nav.advanced": "Advanced",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.retry": "Retry",
  "common.syncNow": "Sync now",
  "common.filter": "Filter",
  "common.empty": "Nothing here yet.",
  "common.start": "Start",
  "common.pause": "Pause",
  "common.resume": "Resume",
  "common.next": "Next",
  "common.previous": "Previous",
  "common.entity": "Entity",
  "common.status": "Status",
  "common.level": "Level",
  "common.allEntities": "All entities",
  "common.allStatuses": "All statuses",
  "common.never": "Never",
  "home.title": "Odoo Connector",
  "home.setupChecklist": "Setup checklist",
  "home.healthCards": "Health cards",
  "home.connectOdoo": "Connect Odoo",
  "home.mapTaxes": "Map taxes",
  "home.runAudit": "Run first-sync audit",
  "home.webhooksUnseen": "No webhooks seen in 24h; verify app webhooks.",
  "home.pendingJobs": "Pending jobs",
  "home.failedJobs24h": "Failed jobs last 24h",
  "home.webhooks24h": "Webhooks last 24h",
  "home.taxMappings": "Tax mappings",
  "home.auditRuns": "Audit runs",
  "home.recentErrors": "Recent errors",
  "home.noRecentErrors": "No recent errors.",
  "home.entityLinks": "EntityLink by entity",
  "home.noLinked": "No linked records yet.",
  "home.plan": "Plan",
  "home.shopifyPlus": "Shopify Plus",
  "connection.title": "Odoo connection",
  "connection.credentials": "Credentials",
  "connection.url": "Odoo URL",
  "connection.database": "Database",
  "connection.username": "Username",
  "connection.apiKey": "API key",
  "connection.test": "Test connection",
  "connection.saved": "Connection saved.",
  "connection.ok": "Connection OK.",
  "connection.status": "Status",
  "connection.noSaved": "No saved connection yet.",
  "connection.mapTaxesLocations": "Map taxes / locations",
  "connection.encryptedNote": "API key is encrypted at rest; never shown after save.",
  "imports.title": "Imports",
  "imports.start": "Start historical import",
  "imports.since": "Since (ISO date, optional)",
  "imports.readAllOrders": "Read all orders (>60 days; requires read_all_orders scope + Shopify approval)",
  "imports.startImport": "Start import",
  "imports.runs": "Import runs",
  "imports.noRuns": "No import runs yet. Start one above.",
  "imports.scheduleJobs": "Import schedule jobs",
  "imports.noJobs": "No import jobs queued.",
  "imports.resumableNote": "Resumable checkpointing; orders older than 60 days require read_all_orders after Shopify approval.",
  "status.title": "Status",
  "status.connection": "Odoo connection",
  "status.queue": "Queue",
  "status.queueDepth": "Queue depth",
  "status.workerHeartbeat": "Worker heartbeat (60s)",
  "status.noWorker": "no active worker",
  "status.perEntity": "Sync status per entity",
  "status.lastSynced": "Last synced",
  "status.errors24h": "Errors (24h)",
  "status.connected": "Connected",
  "logs.title": "Sync logs",
  "logs.filter": "Filter logs",
  "logs.levelAll": "All levels",
  "logs.noLogs": "No logs found for the selected filters.",
  "logs.deadLetter": "Dead-letter jobs",
  "logs.requeueAll": "Re-queue all",
  "records.title": "Records",
  "records.syncAll": "Sync all records now",
  "records.noRecords": "No records linked yet. Run a sync to populate.",
  "records.bulkSync": "Bulk sync uses enqueue",
  "nav.reports": "Reports"
};
const es = {
  "nav.dashboard": "Panel",
  "nav.connection": "Conexión",
  "nav.settings": "Ajustes",
  "nav.mappings": "Asignaciones",
  "nav.audit": "Auditoría",
  "nav.status": "Estado",
  "nav.records": "Registros",
  "nav.logs": "Registros de actividad",
  "nav.imports": "Importaciones",
  "nav.matching": "Coincidencias",
  "nav.rules": "Reglas",
  "nav.conflicts": "Conflictos",
  "nav.setup": "Configuración",
  "nav.sync": "Sincronización",
  "nav.advanced": "Avanzado",
  "common.save": "Guardar",
  "common.cancel": "Cancelar",
  "common.retry": "Reintentar",
  "common.syncNow": "Sincronizar ahora",
  "common.filter": "Filtrar",
  "common.empty": "Aún no hay nada.",
  "common.start": "Iniciar",
  "common.pause": "Pausar",
  "common.resume": "Reanudar",
  "common.next": "Siguiente",
  "common.previous": "Anterior",
  "common.entity": "Entidad",
  "common.status": "Estado",
  "common.level": "Nivel",
  "common.allEntities": "Todas las entidades",
  "common.allStatuses": "Todos los estados",
  "common.never": "Nunca",
  "home.title": "Conector Odoo",
  "home.setupChecklist": "Lista de configuración",
  "home.healthCards": "Tarjetas de salud",
  "home.connectOdoo": "Conectar Odoo",
  "home.mapTaxes": "Asignar impuestos",
  "home.runAudit": "Ejecutar auditoría inicial",
  "home.webhooksUnseen": "No se ven webhooks en 24h; verifique los webhooks de la app.",
  "home.pendingJobs": "Trabajos pendientes",
  "home.failedJobs24h": "Trabajos fallidos en 24h",
  "home.webhooks24h": "Webhooks en 24h",
  "home.taxMappings": "Asignaciones de impuestos",
  "home.auditRuns": "Ejecuciones de auditoría",
  "home.recentErrors": "Errores recientes",
  "home.noRecentErrors": "Sin errores recientes.",
  "home.entityLinks": "EntityLink por entidad",
  "home.noLinked": "Aún no hay registros vinculados.",
  "home.plan": "Plan",
  "home.shopifyPlus": "Shopify Plus",
  "connection.title": "Conexión Odoo",
  "connection.credentials": "Credenciales",
  "connection.url": "URL de Odoo",
  "connection.database": "Base de datos",
  "connection.username": "Usuario",
  "connection.apiKey": "Clave API",
  "connection.test": "Probar conexión",
  "connection.saved": "Conexión guardada.",
  "connection.ok": "Conexión OK.",
  "connection.status": "Estado",
  "connection.noSaved": "Aún no hay conexión guardada.",
  "connection.mapTaxesLocations": "Asignar impuestos / ubicaciones",
  "connection.encryptedNote": "La clave API se cifra en reposo; nunca se muestra tras guardar.",
  "imports.title": "Importaciones",
  "imports.start": "Iniciar importación histórica",
  "imports.since": "Desde (fecha ISO, opcional)",
  "imports.readAllOrders": "Leer todos los pedidos (>60 días; requiere ámbito read_all_orders + aprobación de Shopify)",
  "imports.startImport": "Iniciar importación",
  "imports.runs": "Ejecuciones de importación",
  "imports.noRuns": "Aún no hay ejecuciones. Inicie una arriba.",
  "imports.scheduleJobs": "Trabajos programados de importación",
  "imports.noJobs": "No hay trabajos en cola.",
  "imports.resumableNote": "Puntos de control reanudables; los pedidos con más de 60 días requieren read_all_orders tras la aprobación de Shopify.",
  "status.title": "Estado",
  "status.connection": "Conexión Odoo",
  "status.queue": "Cola",
  "status.queueDepth": "Profundidad de cola",
  "status.workerHeartbeat": "Latido del worker (60s)",
  "status.noWorker": "sin worker activo",
  "status.perEntity": "Estado de sincronización por entidad",
  "status.lastSynced": "Última sincronización",
  "status.errors24h": "Errores (24h)",
  "status.connected": "Conectado",
  "logs.title": "Registros de sincronización",
  "logs.filter": "Filtrar registros",
  "logs.levelAll": "Todos los niveles",
  "logs.noLogs": "No hay registros para los filtros.",
  "logs.deadLetter": "Trabajos no entregados",
  "logs.requeueAll": "Volver a encolar todo",
  "records.title": "Registros",
  "records.syncAll": "Sincronizar todos los registros",
  "records.noRecords": "Aún no hay registros vinculados. Ejecute una sincronización.",
  "records.bulkSync": "La sincronización masiva usa encolado",
  "nav.reports": "Informes"
};
const de = {
  "nav.dashboard": "Übersicht",
  "nav.connection": "Verbindung",
  "nav.settings": "Einstellungen",
  "nav.mappings": "Zuordnungen",
  "nav.audit": "Prüfung",
  "nav.status": "Status",
  "nav.records": "Datensätze",
  "nav.logs": "Protokolle",
  "nav.imports": "Importe",
  "nav.matching": "Zuordnungsprüfung",
  "nav.rules": "Regeln",
  "nav.conflicts": "Konflikte",
  "nav.setup": "Einrichtung",
  "nav.sync": "Synchronisierung",
  "nav.advanced": "Erweitert",
  "common.save": "Speichern",
  "common.cancel": "Abbrechen",
  "common.retry": "Erneut versuchen",
  "common.syncNow": "Jetzt synchronisieren",
  "common.filter": "Filtern",
  "common.empty": "Noch nichts vorhanden.",
  "common.start": "Starten",
  "common.pause": "Pausieren",
  "common.resume": "Fortsetzen",
  "common.next": "Weiter",
  "common.previous": "Zurück",
  "common.entity": "Entität",
  "common.status": "Status",
  "common.level": "Stufe",
  "common.allEntities": "Alle Entitäten",
  "common.allStatuses": "Alle Status",
  "common.never": "Nie",
  "home.title": "Odoo-Connector",
  "home.setupChecklist": "Einrichtungs-Checkliste",
  "home.healthCards": "Statuskarten",
  "home.connectOdoo": "Odoo verbinden",
  "home.mapTaxes": "Steuern zuordnen",
  "home.runAudit": "Erste Synchronisierung prüfen",
  "home.webhooksUnseen": "Keine Webhooks in 24h; App-Webhooks prüfen.",
  "home.pendingJobs": "Ausstehende Aufträge",
  "home.failedJobs24h": "Fehlgeschlagene Aufträge (24h)",
  "home.webhooks24h": "Webhooks (24h)",
  "home.taxMappings": "Steuerzuordnungen",
  "home.auditRuns": "Prüfungen",
  "home.recentErrors": "Letzte Fehler",
  "home.noRecentErrors": "Keine aktuellen Fehler.",
  "home.entityLinks": "EntityLink nach Entität",
  "home.noLinked": "Noch keine verknüpften Datensätze.",
  "home.plan": "Tarif",
  "home.shopifyPlus": "Shopify Plus",
  "connection.title": "Odoo-Verbindung",
  "connection.credentials": "Zugangsdaten",
  "connection.url": "Odoo-URL",
  "connection.database": "Datenbank",
  "connection.username": "Benutzername",
  "connection.apiKey": "API-Schlüssel",
  "connection.test": "Verbindung testen",
  "connection.saved": "Verbindung gespeichert.",
  "connection.ok": "Verbindung OK.",
  "connection.status": "Status",
  "connection.noSaved": "Noch keine gespeicherte Verbindung.",
  "connection.mapTaxesLocations": "Steuern / Standorte zuordnen",
  "connection.encryptedNote": "API-Schlüssel wird verschlüsselt gespeichert; nach dem Speichern nie angezeigt.",
  "imports.title": "Importe",
  "imports.start": "Historischen Import starten",
  "imports.since": "Ab (ISO-Datum, optional)",
  "imports.readAllOrders": "Alle Bestellungen lesen (>60 Tage; erfordert read_all_orders + Shopify-Genehmigung)",
  "imports.startImport": "Import starten",
  "imports.runs": "Importläufe",
  "imports.noRuns": "Noch keine Importläufe. Oben einen starten.",
  "imports.scheduleJobs": "Geplante Importaufträge",
  "imports.noJobs": "Keine Aufträge in der Warteschlange.",
  "imports.resumableNote": "Fortsetzbare Prüfpunkte; Bestellungen älter als 60 Tage erfordern read_all_orders nach Shopify-Genehmigung.",
  "status.title": "Status",
  "status.connection": "Odoo-Verbindung",
  "status.queue": "Warteschlange",
  "status.queueDepth": "Warteschlangentiefe",
  "status.workerHeartbeat": "Worker-Herzschlag (60s)",
  "status.noWorker": "kein aktiver Worker",
  "status.perEntity": "Synchronisierungsstatus je Entität",
  "status.lastSynced": "Zuletzt synchronisiert",
  "status.errors24h": "Fehler (24h)",
  "status.connected": "Verbunden",
  "logs.title": "Synchronisierungsprotokolle",
  "logs.filter": "Protokolle filtern",
  "logs.levelAll": "Alle Stufen",
  "logs.noLogs": "Keine Protokolle für die Filter.",
  "logs.deadLetter": "Nicht zustellbare Aufträge",
  "logs.requeueAll": "Alle erneut einreihen",
  "records.title": "Datensätze",
  "records.syncAll": "Alle Datensätze synchronisieren",
  "records.noRecords": "Noch keine verknüpften Datensätze. Synchronisierung ausführen.",
  "records.bulkSync": "Massen-Synchronisierung nutzt Einreihen",
  "nav.reports": "Berichte"
};
const fr = {
  "nav.dashboard": "Tableau de bord",
  "nav.connection": "Connexion",
  "nav.settings": "Paramètres",
  "nav.mappings": "Mappages",
  "nav.audit": "Audit",
  "nav.status": "État",
  "nav.records": "Enregistrements",
  "nav.logs": "Journaux",
  "nav.imports": "Importations",
  "nav.matching": "Correspondances",
  "nav.rules": "Règles",
  "nav.conflicts": "Conflits",
  "nav.setup": "Configuration",
  "nav.sync": "Synchronisation",
  "nav.advanced": "Avancé",
  "common.save": "Enregistrer",
  "common.cancel": "Annuler",
  "common.retry": "Réessayer",
  "common.syncNow": "Synchroniser maintenant",
  "common.filter": "Filtrer",
  "common.empty": "Rien pour le moment.",
  "common.start": "Démarrer",
  "common.pause": "Pause",
  "common.resume": "Reprendre",
  "common.next": "Suivant",
  "common.previous": "Précédent",
  "common.entity": "Entité",
  "common.status": "État",
  "common.level": "Niveau",
  "common.allEntities": "Toutes les entités",
  "common.allStatuses": "Tous les états",
  "common.never": "Jamais",
  "home.title": "Connecteur Odoo",
  "home.setupChecklist": "Liste de configuration",
  "home.healthCards": "Cartes d'état",
  "home.connectOdoo": "Connecter Odoo",
  "home.mapTaxes": "Mapper les taxes",
  "home.runAudit": "Lancer l'audit de première synchronisation",
  "home.webhooksUnseen": "Aucun webhook en 24h ; vérifiez les webhooks.",
  "home.pendingJobs": "Tâches en attente",
  "home.failedJobs24h": "Tâches échouées (24h)",
  "home.webhooks24h": "Webhooks (24h)",
  "home.taxMappings": "Mappages de taxes",
  "home.auditRuns": "Audits",
  "home.recentErrors": "Erreurs récentes",
  "home.noRecentErrors": "Aucune erreur récente.",
  "home.entityLinks": "EntityLink par entité",
  "home.noLinked": "Aucun enregistrement lié.",
  "home.plan": "Forfait",
  "home.shopifyPlus": "Shopify Plus",
  "connection.title": "Connexion Odoo",
  "connection.credentials": "Identifiants",
  "connection.url": "URL Odoo",
  "connection.database": "Base de données",
  "connection.username": "Nom d'utilisateur",
  "connection.apiKey": "Clé API",
  "connection.test": "Tester la connexion",
  "connection.saved": "Connexion enregistrée.",
  "connection.ok": "Connexion OK.",
  "connection.status": "État",
  "connection.noSaved": "Aucune connexion enregistrée.",
  "connection.mapTaxesLocations": "Mapper taxes / emplacements",
  "connection.encryptedNote": "Clé API chiffrée au repos ; jamais affichée après enregistrement.",
  "imports.title": "Importations",
  "imports.start": "Démarrer une importation historique",
  "imports.since": "Depuis (date ISO, facultatif)",
  "imports.readAllOrders": "Lire toutes les commandes (>60 jours ; nécessite read_all_orders + approbation Shopify)",
  "imports.startImport": "Démarrer l'importation",
  "imports.runs": "Exécutions d'importation",
  "imports.noRuns": "Aucune exécution. Démarrez-en une ci-dessus.",
  "imports.scheduleJobs": "Tâches d'importation planifiées",
  "imports.noJobs": "Aucune tâche en file.",
  "imports.resumableNote": "Points de contrôle reprenables ; les commandes de plus de 60 jours nécessitent read_all_orders après approbation Shopify.",
  "status.title": "État",
  "status.connection": "Connexion Odoo",
  "status.queue": "File d'attente",
  "status.queueDepth": "Profondeur de file",
  "status.workerHeartbeat": "Battement du worker (60s)",
  "status.noWorker": "aucun worker actif",
  "status.perEntity": "État de synchronisation par entité",
  "status.lastSynced": "Dernière synchronisation",
  "status.errors24h": "Erreurs (24h)",
  "status.connected": "Connecté",
  "logs.title": "Journaux de synchronisation",
  "logs.filter": "Filtrer les journaux",
  "logs.levelAll": "Tous les niveaux",
  "logs.noLogs": "Aucun journal pour ces filtres.",
  "logs.deadLetter": "Tâches en échec",
  "logs.requeueAll": "Tout remettre en file",
  "records.title": "Enregistrements",
  "records.syncAll": "Synchroniser tous les enregistrements",
  "records.noRecords": "Aucun enregistrement lié. Lancez une synchronisation.",
  "records.bulkSync": "La synchronisation groupée utilise la mise en file",
  "nav.reports": "Rapports"
};
const SUPPORTED_LOCALES = ["en", "es", "de", "fr"];
const DEFAULT_LOCALE = "en";
const CATALOGS = { en, es, de, fr };
function t(key, locale = DEFAULT_LOCALE) {
  return CATALOGS[locale]?.[key] ?? CATALOGS.en[key] ?? key;
}
function resolveLocale(input = {}) {
  const pick = (raw) => {
    if (!raw) return null;
    const tag = raw.trim().toLowerCase().split(/[-_]/)[0];
    return SUPPORTED_LOCALES.includes(tag) ? tag : null;
  };
  let fromQuery = null;
  if (input.request?.url) {
    try {
      fromQuery = new URL(input.request.url).searchParams.get("locale");
    } catch {
      fromQuery = null;
    }
  }
  return pick(fromQuery) ?? pick(input.request?.headers?.get("accept-language")?.split(",")[0]) ?? pick(input.shopLocale) ?? DEFAULT_LOCALE;
}
const loader$e = async ({
  request
}) => {
  await authenticate.admin(request);
  const locale = resolveLocale({
    request
  });
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    locale
  };
};
const NAV = [{
  key: "nav.dashboard",
  href: "/app"
}, {
  key: "nav.connection",
  href: "/app/connection"
}, {
  key: "nav.settings",
  href: "/app/settings"
}, {
  key: "nav.mappings",
  href: "/app/mappings"
}, {
  key: "nav.status",
  href: "/app/status"
}, {
  key: "nav.records",
  href: "/app/records"
}, {
  key: "nav.logs",
  href: "/app/logs"
}, {
  key: "nav.imports",
  href: "/app/imports"
}, {
  key: "nav.matching",
  href: "/app/matching"
}, {
  key: "nav.rules",
  href: "/app/rules"
}];
const app = UNSAFE_withComponentProps(function App2() {
  const {
    apiKey,
    locale
  } = useLoaderData();
  return /* @__PURE__ */ jsxs(AppProvider, {
    apiKey,
    children: [/* @__PURE__ */ jsx("s-app-nav", {
      children: NAV.map((n) => n.href === "/app" ? /* @__PURE__ */ jsx("s-link", {
        href: n.href,
        rel: "home",
        children: t(n.key, locale)
      }, n.href) : /* @__PURE__ */ jsx("s-link", {
        href: n.href,
        children: t(n.key, locale)
      }, n.href))
    }), /* @__PURE__ */ jsx(Outlet, {})]
  });
});
const ErrorBoundary$c = UNSAFE_withErrorBoundaryProps(function ErrorBoundary() {
  return boundary.error(useRouteError());
});
const headers$c = (headersArgs) => boundary.headers(headersArgs);
const route12 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$c,
  default: app,
  headers: headers$c,
  loader: loader$e
}, Symbol.toStringTag, { value: "Module" }));
const MAX_ROWS = 5e4;
const loader$d = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "sync-jobs";
  let csv;
  let filename;
  switch (type) {
    case "sync-jobs": {
      const rows = await prisma.syncJob.findMany({
        where: {
          shopId
        },
        orderBy: {
          createdAt: "desc"
        },
        take: MAX_ROWS
      });
      csv = syncJobsToCsv(rows);
      filename = `sync-jobs-${shopId}.csv`;
      break;
    }
    case "sync-logs": {
      const rows = await prisma.syncLog.findMany({
        where: {
          shopId
        },
        orderBy: {
          createdAt: "desc"
        },
        take: MAX_ROWS
      });
      csv = syncLogsToCsv(rows);
      filename = `sync-logs-${shopId}.csv`;
      break;
    }
    case "entity-links": {
      const rows = await prisma.entityLink.findMany({
        where: {
          shopId
        },
        take: MAX_ROWS
      });
      csv = entityLinksToCsv(rows);
      filename = `entity-links-${shopId}.csv`;
      break;
    }
    case "conflicts": {
      const rows = await prisma.conflictRecord.findMany({
        where: {
          shopId
        },
        take: MAX_ROWS
      });
      csv = conflictsToCsv(rows);
      filename = `conflicts-${shopId}.csv`;
      break;
    }
    case "audit-findings": {
      const runId = url.searchParams.get("runId") ?? "";
      const run = runId ? await prisma.auditRun.findFirst({
        where: {
          id: runId,
          shopId
        }
      }) : await prisma.auditRun.findFirst({
        where: {
          shopId
        },
        orderBy: {
          createdAt: "desc"
        }
      });
      const findings = Array.isArray(run?.findings) ? run.findings : [];
      const rows = findings.map((f) => ({
        type: String(f["type"] ?? ""),
        entity: String(f["entity"] ?? ""),
        severity: String(f["severity"] ?? ""),
        message: String(f["message"] ?? "")
      }));
      csv = objectsToCsv(rows, ["type", "entity", "severity", "message"]);
      filename = `audit-findings-${shopId}.csv`;
      break;
    }
    case "imports": {
      const rows = await prisma.importRun.findMany({
        where: {
          shopId
        },
        take: MAX_ROWS
      });
      csv = importRunsToCsv(rows);
      filename = `import-runs-${shopId}.csv`;
      break;
    }
    default:
      return new Response(JSON.stringify({
        error: "E_REPORT_UNKNOWN_TYPE"
      }), {
        status: 400,
        headers: {
          "content-type": "application/json"
        }
      });
  }
  return new Response(csv, {
    status: 200,
    headers: csvResponseHeaders(filename)
  });
};
const route13 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$d
}, Symbol.toStringTag, { value: "Module" }));
const loader$c = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({
    request
  });
  const [row, taxCount] = await Promise.all([prisma.odooConnection.findFirst({
    where: {
      shopId
    },
    orderBy: {
      updatedAt: "desc"
    }
  }), prisma.taxMapping.count({
    where: {
      shopId,
      enabled: true
    }
  })]);
  return {
    shopId,
    locale,
    taxMapped: taxCount > 0,
    connection: row ? {
      url: row.url,
      db: row.db,
      username: row.username,
      status: row.status,
      version: row.version,
      adapter: row.adapter,
      edition: row.edition,
      lastErrorCode: row.lastErrorCode,
      lastErrorMessage: row.lastErrorMessage,
      lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
      enterprise: Boolean(row.capabilities?.enterprise)
    } : null
  };
};
const action$b = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "test");
  if (intent === "disconnect") {
    await prisma.odooConnection.deleteMany({
      where: {
        shopId
      }
    });
    return {
      ok: true,
      message: "Disconnected from Odoo. Sensitive connection data was removed."
    };
  }
  const url = String(form.get("url") ?? "").trim();
  const db = String(form.get("db") ?? "").trim();
  const username = String(form.get("username") ?? "").trim();
  const apiKey = String(form.get("apiKey") ?? "");
  if (intent === "retest" || intent === "rotate_key") {
    const row = await prisma.odooConnection.findFirst({
      where: {
        shopId
      },
      orderBy: {
        updatedAt: "desc"
      }
    });
    if (!row) return {
      ok: false,
      code: "E_ODOO_CONFIG",
      message: "No saved connection to re-test."
    };
    const saved = decryptOdooCredentials({
      shopId,
      url: row.url,
      db: row.db,
      username: row.username,
      apiKeyEnc: row.apiKeyEnc
    });
    let testKey = saved.apiKey;
    const newKey = String(form.get("newApiKey") ?? "").trim();
    if (intent === "rotate_key") {
      if (!newKey) return {
        ok: false,
        code: "E_ODOO_CONFIG",
        message: "New API key is required to rotate."
      };
      testKey = newKey;
    }
    try {
      const {
        transport,
        capabilities: capabilities2
      } = await connect({
        url: saved.url,
        db: saved.db,
        username: saved.username,
        apiKey: testKey
      });
      if (!capabilities2.externalApiAvailable) {
        const diag = diagnoseOdooError(new Error(capabilities2.notes[0] ?? "Authentication failed"));
        return {
          ok: false,
          code: diag.code,
          message: diag.userMessage,
          fix: diag.fix
        };
      }
      const versionInfo = await transport.serverVersion();
      const update = {
        status: "ok",
        lastCheckedAt: /* @__PURE__ */ new Date(),
        lastErrorCode: null,
        lastErrorMessage: null,
        version: versionInfo.version,
        major: versionInfo.major,
        edition: capabilities2.edition,
        adapter: capabilities2.adapter
      };
      if (intent === "rotate_key") update["apiKeyEnc"] = encryptOdooCredentials({
        shopId,
        url: saved.url,
        db: saved.db,
        username: saved.username,
        apiKey: testKey
      }).apiKeyEnc;
      await prisma.odooConnection.update({
        where: {
          id: row.id
        },
        data: update
      });
      return {
        ok: true,
        message: intent === "rotate_key" ? "API key rotated." : "Connection re-tested OK.",
        adapter: capabilities2.adapter,
        version: versionInfo.version,
        edition: capabilities2.edition
      };
    } catch (err) {
      const diag = diagnoseOdooError(err);
      return {
        ok: false,
        code: diag.code,
        message: diag.userMessage,
        fix: diag.fix
      };
    }
  }
  if (!url || !db || !username || !apiKey) {
    return {
      ok: false,
      code: "E_ODOO_CONFIG",
      message: "Incomplete Odoo connection."
    };
  }
  try {
    const {
      transport,
      capabilities: capabilities2
    } = await connect({
      url,
      db,
      username,
      apiKey
    });
    if (!capabilities2.externalApiAvailable) {
      const note = capabilities2.notes[0] ?? "Authentication failed";
      const diag = diagnoseOdooError(new Error(note));
      await prisma.odooConnection.upsert({
        where: {
          shopId_url_db: {
            shopId,
            url,
            db
          }
        },
        create: {
          shopId,
          url,
          db,
          username,
          apiKeyEnc: encryptOdooCredentials({
            shopId,
            url,
            db,
            username,
            apiKey
          }).apiKeyEnc,
          status: "error",
          lastErrorCode: diag.code,
          lastErrorMessage: diag.userMessage,
          lastCheckedAt: /* @__PURE__ */ new Date(),
          capabilities: {}
        },
        update: {
          username,
          status: "error",
          lastErrorCode: diag.code,
          lastErrorMessage: diag.userMessage,
          lastCheckedAt: /* @__PURE__ */ new Date()
        }
      });
      return {
        ok: false,
        code: diag.code,
        message: diag.userMessage,
        fix: diag.fix
      };
    }
    const versionInfo = await transport.serverVersion();
    const stored = encryptOdooCredentials({
      shopId,
      url,
      db,
      username,
      apiKey
    });
    await prisma.odooConnection.upsert({
      where: {
        shopId_url_db: {
          shopId,
          url,
          db
        }
      },
      create: {
        shopId,
        url,
        db,
        username,
        apiKeyEnc: stored.apiKeyEnc,
        version: versionInfo.version,
        major: versionInfo.major,
        edition: capabilities2.edition,
        adapter: capabilities2.adapter,
        hosting: capabilities2.hosting ?? null,
        capabilities: {
          enterprise: hasEnterprise(capabilities2),
          modules: capabilities2.modules ?? [],
          multiCompany: capabilities2.multiCompany ?? false,
          warehouses: capabilities2.warehouses ?? [],
          currencies: capabilities2.currencies ?? []
        },
        status: "ok",
        lastCheckedAt: /* @__PURE__ */ new Date(),
        lastErrorCode: null,
        lastErrorMessage: null
      },
      update: {
        username,
        apiKeyEnc: stored.apiKeyEnc,
        version: versionInfo.version,
        major: versionInfo.major,
        edition: capabilities2.edition,
        adapter: capabilities2.adapter,
        hosting: capabilities2.hosting ?? null,
        capabilities: {
          enterprise: hasEnterprise(capabilities2),
          modules: capabilities2.modules ?? [],
          multiCompany: capabilities2.multiCompany ?? false,
          warehouses: capabilities2.warehouses ?? [],
          currencies: capabilities2.currencies ?? []
        },
        status: "ok",
        lastCheckedAt: /* @__PURE__ */ new Date(),
        lastErrorCode: null,
        lastErrorMessage: null
      }
    });
    const smoke = {
      partners: await transport.searchCount("res.partner", []),
      products: await transport.searchCount("product.template", [])
    };
    return {
      ok: true,
      message: intent === "save" ? "Connection saved." : "Connection OK.",
      adapter: capabilities2.adapter,
      version: versionInfo.version,
      edition: capabilities2.edition,
      enterpriseBlocked: requiresEnterprise(capabilities2),
      smoke
    };
  } catch (err) {
    const diag = diagnoseOdooError(err);
    void redact(err);
    return {
      ok: false,
      code: diag.code,
      message: diag.userMessage,
      fix: diag.fix
    };
  }
};
const app_connection = UNSAFE_withComponentProps(function ConnectionPage() {
  const {
    connection,
    shopId,
    locale,
    taxMapped
  } = useLoaderData();
  const actionData = useActionData();
  const intentRef = useRef(null);
  return /* @__PURE__ */ jsxs("s-page", {
    heading: t("connection.title", locale),
    children: [/* @__PURE__ */ jsxs("s-section", {
      heading: t("connection.credentials", locale),
      children: [/* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Shop: ", shopId, ". ", t("connection.encryptedNote", locale)]
      }), /* @__PURE__ */ jsx(Form, {
        method: "post",
        children: /* @__PURE__ */ jsxs("s-stack", {
          direction: "block",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-url-field", {
            label: t("connection.url", locale),
            name: "url",
            value: connection?.url ?? "",
            placeholder: "https://odoo.example.com",
            required: true
          }), /* @__PURE__ */ jsx("s-text-field", {
            label: t("connection.database", locale),
            name: "db",
            value: connection?.db ?? "",
            required: true
          }), /* @__PURE__ */ jsx("s-text-field", {
            label: t("connection.username", locale),
            name: "username",
            value: connection?.username ?? "",
            required: true
          }), /* @__PURE__ */ jsx("s-password-field", {
            label: t("connection.apiKey", locale),
            name: "apiKey",
            autocomplete: "off",
            required: true
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "intent",
            defaultValue: "test",
            ref: intentRef
          }), /* @__PURE__ */ jsxs("s-stack", {
            direction: "inline",
            gap: "base",
            children: [/* @__PURE__ */ jsx("s-button", {
              type: "submit",
              variant: "secondary",
              onClick: () => {
                if (intentRef.current) intentRef.current.value = "test";
              },
              children: t("connection.test", locale)
            }), /* @__PURE__ */ jsx("s-button", {
              type: "submit",
              variant: "primary",
              onClick: () => {
                if (intentRef.current) intentRef.current.value = "save";
              },
              children: "Save"
            })]
          })]
        })
      })]
    }), /* @__PURE__ */ jsxs("s-section", {
      heading: t("connection.status", locale),
      children: [actionData?.ok === true ? /* @__PURE__ */ jsxs("s-banner", {
        tone: "success",
        children: [actionData.message, actionData.version ? ` Version ${actionData.version}` : "", actionData.adapter ? ` · adapter ${actionData.adapter}` : "", actionData.edition ? ` · ${actionData.edition}` : "", actionData.enterpriseBlocked ? " · Enterprise-only features will be gated on Community." : "", actionData.smoke ? ` · smoke: partners ${actionData.smoke.partners}, products ${actionData.smoke.products}` : ""]
      }) : null, actionData?.ok === false ? /* @__PURE__ */ jsxs("s-banner", {
        tone: "critical",
        children: ["[", actionData.code, "] ", actionData.message, actionData.fix ? ` Fix: ${actionData.fix}` : ""]
      }) : null, connection ? /* @__PURE__ */ jsxs("s-paragraph", {
        children: [/* @__PURE__ */ jsx("s-badge", {
          tone: connection.status === "ok" ? "success" : connection.status === "error" ? "critical" : "warning",
          children: connection.status === "ok" ? "Connected" : connection.status === "error" ? "Error" : "Not set up"
        }), connection.version ? ` · ${connection.version}` : "", connection.adapter ? ` · ${connection.adapter}` : "", connection.lastCheckedAt ? ` · checked ${connection.lastCheckedAt}` : ""]
      }) : /* @__PURE__ */ jsx("s-paragraph", {
        children: t("connection.noSaved", locale)
      }), connection?.lastErrorCode ? /* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Last error: [", connection.lastErrorCode, "] ", connection.lastErrorMessage]
      }) : null, /* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Version ", connection?.version ?? "—", " · adapter ", connection?.adapter ?? "—", " · edition ", connection?.edition ?? "—", connection?.enterprise ? "" : " · Community: Enterprise features gated."]
      }), !taxMapped ? /* @__PURE__ */ jsxs("s-banner", {
        tone: "warning",
        children: [t("home.mapTaxes", locale), " ", /* @__PURE__ */ jsx("s-link", {
          href: "/app/mappings",
          children: t("connection.mapTaxesLocations", locale)
        })]
      }) : /* @__PURE__ */ jsx("s-paragraph", {
        children: /* @__PURE__ */ jsx("s-link", {
          href: "/app/mappings",
          children: t("connection.mapTaxesLocations", locale)
        })
      }), connection ? /* @__PURE__ */ jsxs("s-stack", {
        direction: "block",
        gap: "base",
        children: [/* @__PURE__ */ jsx("s-paragraph", {
          color: "subdued",
          children: "Supports Odoo 16–19."
        }), /* @__PURE__ */ jsxs(Form, {
          method: "post",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "intent",
            value: "retest"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "Re-test saved connection"
          })]
        }), /* @__PURE__ */ jsxs(Form, {
          method: "post",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "intent",
            value: "rotate_key"
          }), /* @__PURE__ */ jsxs("s-stack", {
            direction: "inline",
            gap: "base",
            children: [/* @__PURE__ */ jsx("s-password-field", {
              label: "New API key",
              name: "newApiKey",
              autocomplete: "off"
            }), /* @__PURE__ */ jsx("s-button", {
              type: "submit",
              variant: "secondary",
              children: "Rotate API key"
            })]
          })]
        }), /* @__PURE__ */ jsxs(Form, {
          method: "post",
          onSubmit: (event) => {
            if (!window.confirm("Disconnect from Odoo and remove sensitive connection data?")) event.preventDefault();
          },
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "intent",
            value: "disconnect"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            tone: "critical",
            children: "Disconnect"
          })]
        })]
      }) : null]
    })]
  });
});
const ErrorBoundary$b = UNSAFE_withErrorBoundaryProps(function ErrorBoundary2() {
  return boundary.error(useRouteError());
});
const headers$b = (headersArgs) => boundary.headers(headersArgs);
const route14 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$b,
  action: action$b,
  default: app_connection,
  headers: headers$b,
  loader: loader$c
}, Symbol.toStringTag, { value: "Module" }));
const loader$b = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const [records, logs] = await Promise.all([prisma.conflictRecord.findMany({
    where: {
      shopId: session.shop
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 100
  }), prisma.syncLog.findMany({
    where: {
      shopId: session.shop,
      level: {
        in: ["warn", "error"]
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 100
  })]);
  return {
    records,
    logs
  };
};
const action$a = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  try {
    const id = String(form.get("id") ?? "");
    if (!id) return {
      ok: false,
      error: "Missing conflict id."
    };
    const conflict = await prisma.conflictRecord.findFirst({
      where: {
        id,
        shopId
      }
    });
    if (!conflict) return {
      ok: false,
      error: "Conflict not found."
    };
    let resolution;
    let resolvedValue;
    switch (intent) {
      case "resolve_shopify":
        resolution = "shopify";
        resolvedValue = conflict.shopifyValue;
        break;
      case "resolve_odoo":
        resolution = "odoo";
        resolvedValue = conflict.odooValue;
        break;
      case "resolve_manual": {
        resolution = "manual";
        const raw = String(form.get("manual_value") ?? "").trim();
        try {
          resolvedValue = raw ? JSON.parse(raw) : raw;
        } catch {
          resolvedValue = raw;
        }
        break;
      }
      case "resolve_master":
        resolution = "master";
        break;
      default:
        return {
          ok: false,
          error: "Unknown intent."
        };
    }
    await prisma.conflictRecord.update({
      where: {
        id
      },
      data: {
        resolution,
        resolvedAt: /* @__PURE__ */ new Date(),
        ...intent === "resolve_manual" ? {
          shopifyValue: resolvedValue,
          odooValue: resolvedValue
        } : {}
      }
    });
    return {
      ok: true,
      message: `Conflict resolved as ${resolution}.`
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Failed."
    };
  }
};
const app_conflicts = UNSAFE_withComponentProps(function Conflicts() {
  const {
    records
  } = useLoaderData();
  const actionData = useActionData();
  return /* @__PURE__ */ jsxs("s-page", {
    heading: "Conflicts",
    children: [actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
      tone: "success",
      children: actionData.message
    }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
      tone: "critical",
      children: actionData.error
    }) : null, /* @__PURE__ */ jsx("s-section", {
      heading: "Conflict records",
      children: records.length === 0 ? /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No conflicts",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Conflicts requiring review will appear here."
        })
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Field"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Shopify"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Resolution"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Resolve"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: records.map((c) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: c.entity
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: c.field
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("code", {
                children: JSON.stringify(c.shopifyValue)?.slice(0, 60) ?? "—"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("code", {
                children: JSON.stringify(c.odooValue)?.slice(0, 60) ?? "—"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: c.resolution ? "success" : "warning",
                children: c.resolution ?? "unresolved"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: !c.resolution ? /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "resolve_shopify"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: c.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: "Shopify master"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "resolve_odoo"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: c.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: "Odoo master"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "resolve_manual"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: c.id
                  }), /* @__PURE__ */ jsxs("s-stack", {
                    direction: "inline",
                    gap: "base",
                    children: [/* @__PURE__ */ jsx("s-text-field", {
                      label: "Manual value (JSON)",
                      name: "manual_value"
                    }), /* @__PURE__ */ jsx("s-button", {
                      type: "submit",
                      variant: "secondary",
                      children: "Manual"
                    })]
                  })]
                })]
              }) : null
            })]
          }, c.id))
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Conflicts & errors",
      children: /* @__PURE__ */ jsx("s-button", {
        variant: "secondary",
        href: "/app/logs",
        children: "Open logs"
      })
    })]
  });
});
const ErrorBoundary$a = UNSAFE_withErrorBoundaryProps(function ErrorBoundary3() {
  return boundary.error(useRouteError());
});
const headers$a = (headersArgs) => boundary.headers(headersArgs);
const route15 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$a,
  action: action$a,
  default: app_conflicts,
  headers: headers$a,
  loader: loader$b
}, Symbol.toStringTag, { value: "Module" }));
async function resolveOdooStoredConnection(shopId) {
  const row = await prisma.odooConnection.findFirst({ where: { shopId, status: "ok" }, orderBy: { updatedAt: "desc" } });
  if (!row) return null;
  return { shopId: row.shopId, url: row.url, db: row.db, username: row.username, apiKeyEnc: row.apiKeyEnc, companyId: row.companyId ?? null };
}
const TABS = ["tax", "payment", "shipping", "location", "journal", "pricelist"];
const loader$a = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const [taxMappings, paymentMappings, shippingMappings, locationMappings, journalMappings, pricelistMappings, connection] = await Promise.all([prisma.taxMapping.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    }
  }), prisma.paymentMapping.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    }
  }), prisma.shippingMapping.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    }
  }), prisma.locationMapping.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    }
  }), prisma.journalMapping.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    }
  }), prisma.pricelistMapping.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    }
  }), prisma.odooConnection.findFirst({
    where: {
      shopId
    },
    orderBy: {
      updatedAt: "desc"
    },
    select: {
      url: true
    }
  })]);
  const url = new URL(request.url);
  const rawTab = url.searchParams.get("tab") ?? "tax";
  const tab = TABS.includes(rawTab) ? rawTab : "tax";
  return {
    tab,
    taxMappings,
    paymentMappings,
    shippingMappings,
    locationMappings,
    journalMappings,
    pricelistMappings,
    odooBaseUrl: connection?.url ?? null
  };
};
const ODOO_MODEL_FOR = {
  tax: "account.tax",
  payment: "account.journal",
  shipping: "delivery.carrier",
  location: "stock.warehouse",
  journal: "account.journal",
  pricelist: "product.pricelist"
};
function parsePositiveInt(raw) {
  const s = raw.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}
async function verifyOdooId(shopId, model, id) {
  try {
    const stored = await resolveOdooStoredConnection(shopId);
    if (!stored) return {
      verified: false,
      note: "no Odoo connection; id not verified"
    };
    const creds = decryptOdooCredentials(stored);
    const {
      transport
    } = await connect({
      url: creds.url,
      db: creds.db,
      username: creds.username,
      apiKey: creds.apiKey
    });
    const found = await transport.searchRead(model, {
      domain: [["id", "=", id]],
      fields: ["id"],
      limit: 1
    });
    return found.length > 0 ? {
      verified: true,
      note: `verified in Odoo (${model}#${id})`
    } : {
      verified: false,
      note: `not found in Odoo (${model}#${id})`
    };
  } catch (e) {
    return {
      verified: false,
      note: `Odoo check skipped: ${e instanceof Error ? e.message : "error"}`
    };
  }
}
const action$9 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const verify = form.get("verify_odoo") === "on" || form.get("verify_odoo") === "true";
  const url = new URL(request.url);
  const rawTab = url.searchParams.get("tab") ?? "tax";
  const tab = TABS.includes(rawTab) ? rawTab : "tax";
  try {
    if (intent.startsWith("delete_")) {
      const kind = intent.slice("delete_".length);
      const id = String(form.get("id") ?? "");
      if (!id) return {
        ok: false,
        error: "Missing id."
      };
      const where = {
        id,
        shopId
      };
      switch (kind) {
        case "tax":
          await prisma.taxMapping.deleteMany({
            where
          });
          break;
        case "payment":
          await prisma.paymentMapping.deleteMany({
            where
          });
          break;
        case "shipping":
          await prisma.shippingMapping.deleteMany({
            where
          });
          break;
        case "location":
          await prisma.locationMapping.deleteMany({
            where
          });
          break;
        case "journal":
          await prisma.journalMapping.deleteMany({
            where
          });
          break;
        case "pricelist":
          await prisma.pricelistMapping.deleteMany({
            where
          });
          break;
        default:
          return {
            ok: false,
            error: "Unknown delete target."
          };
      }
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent.startsWith("toggle_")) {
      const kind = intent.slice("toggle_".length);
      const id = String(form.get("id") ?? "");
      const enabled = String(form.get("enabled") ?? "true") === "true";
      const where = {
        id,
        shopId
      };
      const data = {
        enabled
      };
      switch (kind) {
        case "tax":
          await prisma.taxMapping.updateMany({
            where,
            data
          });
          break;
        case "payment":
          await prisma.paymentMapping.updateMany({
            where,
            data
          });
          break;
        case "shipping":
          await prisma.shippingMapping.updateMany({
            where,
            data
          });
          break;
        case "location":
          await prisma.locationMapping.updateMany({
            where,
            data
          });
          break;
        case "journal":
          await prisma.journalMapping.updateMany({
            where,
            data
          });
          break;
        case "pricelist":
          await prisma.pricelistMapping.updateMany({
            where,
            data
          });
          break;
        default:
          return {
            ok: false,
            error: "Unknown toggle target."
          };
      }
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent === "save_tax") {
      const shopifyTax = String(form.get("shopify_tax") ?? "").trim();
      const odooTaxId = parsePositiveInt(String(form.get("odoo_tax_id") ?? ""));
      if (!shopifyTax || odooTaxId === null) return {
        ok: false,
        error: "Shopify tax rate and a positive integer Odoo tax ID are required."
      };
      if (verify) await verifyOdooId(shopId, "account.tax", odooTaxId);
      await prisma.taxMapping.upsert({
        where: {
          shopId_shopifyTaxName: {
            shopId,
            shopifyTaxName: shopifyTax
          }
        },
        create: {
          shopId,
          shopifyTaxName: shopifyTax,
          odooTaxId,
          enabled: true
        },
        update: {
          odooTaxId
        }
      });
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent === "save_payment") {
      const gateway = String(form.get("gateway") ?? "").trim();
      const odooJournalId = parsePositiveInt(String(form.get("odoo_journal_id") ?? ""));
      if (!gateway || odooJournalId === null) return {
        ok: false,
        error: "Gateway and a positive integer Odoo journal ID are required."
      };
      if (verify) await verifyOdooId(shopId, "account.journal", odooJournalId);
      await prisma.paymentMapping.upsert({
        where: {
          shopId_gateway: {
            shopId,
            gateway
          }
        },
        create: {
          shopId,
          gateway,
          odooJournalId,
          enabled: true
        },
        update: {
          odooJournalId
        }
      });
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent === "save_shipping") {
      const shopifyHandle = String(form.get("shopify_shipping") ?? "").trim();
      const odooCarrierId = parsePositiveInt(String(form.get("odoo_carrier_id") ?? ""));
      if (!shopifyHandle || odooCarrierId === null) return {
        ok: false,
        error: "Shipping method and a positive integer Odoo carrier ID are required."
      };
      if (verify) await verifyOdooId(shopId, "delivery.carrier", odooCarrierId);
      await prisma.shippingMapping.upsert({
        where: {
          shopId_shopifyShippingHandle: {
            shopId,
            shopifyShippingHandle: shopifyHandle
          }
        },
        create: {
          shopId,
          shopifyShippingHandle: shopifyHandle,
          odooCarrierId,
          enabled: true
        },
        update: {
          odooCarrierId
        }
      });
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent === "save_location") {
      const shopifyLocationId = String(form.get("shopify_location_id") ?? "").trim();
      const odooWarehouseId = parsePositiveInt(String(form.get("odoo_warehouse_id") ?? ""));
      if (!shopifyLocationId || odooWarehouseId === null) return {
        ok: false,
        error: "Shopify location ID and a positive integer Odoo warehouse ID are required."
      };
      if (verify) await verifyOdooId(shopId, "stock.warehouse", odooWarehouseId);
      await prisma.locationMapping.upsert({
        where: {
          shopId_shopifyLocationId: {
            shopId,
            shopifyLocationId
          }
        },
        create: {
          shopId,
          shopifyLocationId,
          odooWarehouseId,
          enabled: true
        },
        update: {
          odooWarehouseId
        }
      });
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent === "save_journal") {
      const gateway = String(form.get("gateway") ?? "").trim();
      const odooJournalId = parsePositiveInt(String(form.get("odoo_journal_id") ?? ""));
      if (!gateway || odooJournalId === null) return {
        ok: false,
        error: "Gateway and a positive integer Odoo journal ID are required."
      };
      if (verify) await verifyOdooId(shopId, "account.journal", odooJournalId);
      await prisma.journalMapping.upsert({
        where: {
          shopId_gateway: {
            shopId,
            gateway
          }
        },
        create: {
          shopId,
          gateway,
          odooJournalId,
          enabled: true
        },
        update: {
          odooJournalId
        }
      });
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent === "save_pricelist") {
      const marketOrCatalog = String(form.get("market_or_catalog") ?? "").trim();
      const odooPricelistId = parsePositiveInt(String(form.get("odoo_pricelist_id") ?? ""));
      if (!marketOrCatalog || odooPricelistId === null) return {
        ok: false,
        error: "Market/catalog and a positive integer Odoo pricelist ID are required."
      };
      if (verify) await verifyOdooId(shopId, "product.pricelist", odooPricelistId);
      await prisma.pricelistMapping.upsert({
        where: {
          shopId_marketOrCatalog: {
            shopId,
            marketOrCatalog
          }
        },
        create: {
          shopId,
          marketOrCatalog,
          odooPricelistId,
          enabled: true
        },
        update: {
          odooPricelistId
        }
      });
      throw redirect(`/app/mappings?tab=${tab}`);
    }
    if (intent.startsWith("lookup_")) {
      const kind = intent.slice("lookup_".length);
      const id = parsePositiveInt(String(form.get("odoo_id") ?? ""));
      if (id === null) return {
        ok: false,
        error: "Enter a positive integer Odoo ID to look up."
      };
      const model = ODOO_MODEL_FOR[kind] ?? "product.template";
      const v = await verifyOdooId(shopId, model, id);
      return v.verified ? {
        ok: true,
        message: `Found ${model}#${id} in Odoo.`
      } : {
        ok: false,
        error: v.note
      };
    }
    return {
      ok: false,
      error: "Unknown intent."
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Save failed."
    };
  }
};
const TAB_LABELS = {
  tax: "Tax",
  payment: "Payment",
  shipping: "Shipping",
  location: "Location",
  journal: "Journal",
  pricelist: "Pricelist"
};
const app_mappings = UNSAFE_withComponentProps(function MappingsPage() {
  const {
    tab,
    taxMappings,
    paymentMappings,
    shippingMappings,
    locationMappings,
    journalMappings,
    pricelistMappings
  } = useLoaderData();
  const actionData = useActionData();
  return /* @__PURE__ */ jsxs("s-page", {
    heading: "Mappings",
    children: [actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
      tone: "success",
      children: actionData.message
    }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
      tone: "critical",
      children: actionData.error
    }) : null, /* @__PURE__ */ jsx("s-stack", {
      direction: "inline",
      gap: "base",
      children: TABS.map((t2) => /* @__PURE__ */ jsx("s-button", {
        href: `/app/mappings?tab=${t2}`,
        variant: tab === t2 ? "primary" : "secondary",
        children: TAB_LABELS[t2]
      }, t2))
    }), tab === "tax" ? /* @__PURE__ */ jsxs("s-section", {
      heading: "Tax mappings — Shopify tax rate → Odoo account.tax",
      children: [/* @__PURE__ */ jsx("s-paragraph", {
        children: "Map each Shopify tax rate name to an Odoo tax ID. Find tax IDs in Odoo → Accounting → Taxes."
      }), /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "save_tax"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Shopify tax name",
            name: "shopify_tax",
            placeholder: "e.g. GST 10%"
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Odoo tax ID",
            name: "odoo_tax_id",
            placeholder: "e.g. 7"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Verify in Odoo",
            name: "verify_odoo"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add mapping"
          })]
        })]
      }), taxMappings.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Shopify tax name"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo tax ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: taxMappings.map((m) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: m.shopifyTaxName
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(m.odooTaxId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: m.enabled ? "success" : "neutral",
                children: m.enabled ? "Yes" : "No"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_tax"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: m.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: m.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_tax"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, m.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No tax mappings yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above."
        })
      })]
    }) : null, tab === "payment" ? /* @__PURE__ */ jsxs("s-section", {
      heading: "Payment gateway → Odoo journal",
      children: [/* @__PURE__ */ jsx("s-paragraph", {
        children: "Map each Shopify payment gateway to an Odoo account.journal ID."
      }), /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "save_payment"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Shopify gateway",
            name: "gateway",
            placeholder: "e.g. shopify_payments"
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Odoo journal ID",
            name: "odoo_journal_id",
            placeholder: "e.g. 6"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Verify in Odoo",
            name: "verify_odoo"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add mapping"
          })]
        })]
      }), paymentMappings.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Gateway"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo journal ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: paymentMappings.map((m) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: m.gateway
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(m.odooJournalId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: m.enabled ? "success" : "neutral",
                children: m.enabled ? "Yes" : "No"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_payment"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: m.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: m.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_payment"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, m.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No payment mappings yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above."
        })
      })]
    }) : null, tab === "shipping" ? /* @__PURE__ */ jsxs("s-section", {
      heading: "Shopify shipping method → Odoo carrier",
      children: [/* @__PURE__ */ jsx("s-paragraph", {
        children: "Map Shopify shipping method handles to Odoo delivery.carrier IDs."
      }), /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "save_shipping"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Shopify shipping handle",
            name: "shopify_shipping",
            placeholder: "e.g. standard"
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Odoo carrier ID",
            name: "odoo_carrier_id",
            placeholder: "e.g. 3"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Verify in Odoo",
            name: "verify_odoo"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add mapping"
          })]
        })]
      }), shippingMappings.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Shopify shipping handle"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo carrier ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: shippingMappings.map((m) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: m.shopifyShippingHandle
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(m.odooCarrierId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: m.enabled ? "success" : "neutral",
                children: m.enabled ? "Yes" : "No"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_shipping"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: m.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: m.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_shipping"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, m.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No shipping mappings yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above."
        })
      })]
    }) : null, tab === "location" ? /* @__PURE__ */ jsxs("s-section", {
      heading: "Shopify location → Odoo warehouse",
      children: [/* @__PURE__ */ jsx("s-paragraph", {
        children: "Map each Shopify location ID to an Odoo stock.warehouse ID."
      }), /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "save_location"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Shopify location ID",
            name: "shopify_location_id",
            placeholder: "gid://shopify/Location/12345"
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Odoo warehouse ID",
            name: "odoo_warehouse_id",
            placeholder: "e.g. 1"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Verify in Odoo",
            name: "verify_odoo"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add mapping"
          })]
        })]
      }), locationMappings.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Shopify location ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo warehouse ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: locationMappings.map((m) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: m.shopifyLocationId
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(m.odooWarehouseId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: m.enabled ? "Yes" : "No"
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_location"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: m.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: m.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_location"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, m.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No location mappings yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above."
        })
      })]
    }) : null, tab === "journal" ? /* @__PURE__ */ jsxs("s-section", {
      heading: "Journal mapping — gateway → Odoo account.journal (A3)",
      children: [/* @__PURE__ */ jsx("s-paragraph", {
        children: "Distinct journal mapping layer (separate from payment mapping)."
      }), /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "save_journal"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Gateway",
            name: "gateway",
            placeholder: "e.g. shopify_payments"
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Odoo journal ID",
            name: "odoo_journal_id",
            placeholder: "e.g. 6"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Verify in Odoo",
            name: "verify_odoo"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add mapping"
          })]
        })]
      }), journalMappings.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Gateway"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo journal ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: journalMappings.map((m) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: m.gateway
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(m.odooJournalId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: m.enabled ? "success" : "neutral",
                children: m.enabled ? "Yes" : "No"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_journal"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: m.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: m.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_journal"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, m.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No journal mappings yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above."
        })
      })]
    }) : null, tab === "pricelist" ? /* @__PURE__ */ jsxs("s-section", {
      heading: "Pricelist mapping — market/catalog → Odoo product.pricelist (A6)",
      children: [/* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "save_pricelist"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Shopify market / catalog",
            name: "market_or_catalog",
            placeholder: "e.g. US"
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Odoo pricelist ID",
            name: "odoo_pricelist_id",
            placeholder: "e.g. 1"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Verify in Odoo",
            name: "verify_odoo"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add mapping"
          })]
        })]
      }), pricelistMappings.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Market / catalog"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo pricelist ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: pricelistMappings.map((m) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: m.marketOrCatalog
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(m.odooPricelistId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: m.enabled ? "success" : "neutral",
                children: m.enabled ? "Yes" : "No"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_pricelist"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: m.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: m.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_pricelist"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: m.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, m.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No pricelist mappings yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above."
        })
      })]
    }) : null]
  });
});
const ErrorBoundary$9 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary4() {
  return boundary.error(useRouteError());
});
const headers$9 = (headersArgs) => boundary.headers(headersArgs);
const route16 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$9,
  action: action$9,
  default: app_mappings,
  headers: headers$9,
  loader: loader$a
}, Symbol.toStringTag, { value: "Module" }));
const loader$9 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const candidates = await prisma.matchCandidate.findMany({
    where: {
      shopId: session.shop
    },
    orderBy: {
      score: "desc"
    },
    take: 100
  });
  const links = await prisma.entityLink.findMany({
    where: {
      shopId: session.shop
    },
    orderBy: {
      lastSyncedAt: "desc"
    },
    take: 100
  });
  return {
    candidates,
    links
  };
};
const action$8 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  try {
    if (intent === "unlink") {
      const linkId = String(form.get("linkId") ?? "");
      if (!linkId) return {
        ok: false,
        error: "Missing link id."
      };
      await prisma.entityLink.deleteMany({
        where: {
          id: linkId,
          shopId
        }
      });
      return {
        ok: true,
        message: "Link removed."
      };
    }
    if (intent === "run_matching") {
      await enqueueSyncJob({
        shopId,
        entityType: "matching",
        entityId: `matching:${Date.now()}`,
        direction: "bidirectional",
        source: "manual",
        payload: {
          entity: "product"
        },
        operation: "match",
        idempotencyKey: `matching:${shopId}:${Date.now()}`
      });
      return {
        ok: true,
        message: "Matching queued. Refresh shortly to see candidates."
      };
    }
    const id = String(form.get("id") ?? "");
    if (!id) return {
      ok: false,
      error: "Missing candidate id."
    };
    const candidate = await prisma.matchCandidate.findFirst({
      where: {
        id,
        shopId
      }
    });
    if (!candidate) return {
      ok: false,
      error: "Candidate not found."
    };
    if (intent === "approve") {
      await prisma.matchCandidate.update({
        where: {
          id
        },
        data: {
          status: "approved"
        }
      });
      return {
        ok: true,
        message: "Candidate approved."
      };
    }
    if (intent === "reject") {
      await prisma.matchCandidate.update({
        where: {
          id
        },
        data: {
          status: "rejected"
        }
      });
      return {
        ok: true,
        message: "Candidate rejected."
      };
    }
    if (intent === "link" || intent === "approve_and_link") {
      const odooModel = odooModelFor(candidate.entity);
      await upsertEntityLink({
        shopId,
        entityType: candidate.entity,
        shopifyId: candidate.shopifyId,
        status: "ok",
        odooModel,
        odooId: candidate.odooId,
        lastWrittenBy: "manual"
      });
      await prisma.matchCandidate.update({
        where: {
          id
        },
        data: {
          status: "linked"
        }
      });
      return {
        ok: true,
        message: `Linked ${candidate.shopifyId} ↔ ${odooModel}#${candidate.odooId}.`
      };
    }
    if (intent === "manual_link") {
      const shopifyId = String(form.get("shopify_id") ?? "").trim();
      const odooId = String(form.get("odoo_id") ?? "").trim();
      const entity = String(form.get("entity") ?? candidate.entity);
      if (!shopifyId || !odooId) return {
        ok: false,
        error: "shopify_id and odoo_id are required."
      };
      await upsertEntityLink({
        shopId,
        entityType: entity,
        shopifyId,
        status: "ok",
        odooModel: odooModelFor(entity),
        odooId,
        lastWrittenBy: "manual"
      });
      await prisma.matchCandidate.update({
        where: {
          id
        },
        data: {
          status: "linked",
          shopifyId,
          odooId
        }
      });
      return {
        ok: true,
        message: `Manually linked ${shopifyId} ↔ ${odooId}.`
      };
    }
    return {
      ok: false,
      error: "Unknown intent."
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Failed."
    };
  }
};
function methodLabel(method) {
  const labels = {
    sku: "SKU exact",
    barcode: "Barcode exact",
    title: "Title match",
    title_token: "Title match"
  };
  return labels[method] ?? method;
}
const app_matching = UNSAFE_withComponentProps(function Matching() {
  const {
    candidates,
    links
  } = useLoaderData();
  const actionData = useActionData();
  return /* @__PURE__ */ jsxs("s-page", {
    heading: "Matching",
    children: [actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
      tone: "success",
      children: actionData.message
    }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
      tone: "critical",
      children: actionData.error
    }) : null, /* @__PURE__ */ jsx("s-section", {
      children: /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "run_matching"
        }), /* @__PURE__ */ jsx("s-button", {
          type: "submit",
          variant: "primary",
          children: "Run matching"
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Match candidates",
      subheading: "Review queue.",
      children: candidates.length === 0 ? /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No candidates yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Candidates appear after matching runs."
        })
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Shopify ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Score"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Method"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Status"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: candidates.map((c) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: c.entity
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: c.shopifyId
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: c.odooId
            }), /* @__PURE__ */ jsxs("s-table-cell", {
              children: [Math.round(c.score * 100), "% · ", methodLabel(c.method)]
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: methodLabel(c.method)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: c.status === "linked" ? "success" : c.status === "approved" ? "neutral" : c.status === "rejected" ? "critical" : "neutral",
                children: c.status
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: c.status === "pending" ? /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "approve"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: c.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: "Approve"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "link"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: c.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "primary",
                    children: "Link"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "reject"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: c.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Reject"
                  })]
                })]
              }) : null
            })]
          }, c.id))
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Entity links",
      children: links.length === 0 ? /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No matches yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Links appear after sync."
        })
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Shopify ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Status"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: links.map((l) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: l.entityType
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: l.shopifyId
            }), /* @__PURE__ */ jsxs("s-table-cell", {
              children: [l.odooModel, "#", l.odooId]
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: l.status === "ok" ? "success" : l.status === "error" ? "critical" : "neutral",
                children: l.status
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs(Form, {
                method: "post",
                children: [/* @__PURE__ */ jsx("input", {
                  type: "hidden",
                  name: "intent",
                  value: "unlink"
                }), /* @__PURE__ */ jsx("input", {
                  type: "hidden",
                  name: "linkId",
                  value: l.id
                }), /* @__PURE__ */ jsx("s-button", {
                  type: "submit",
                  variant: "secondary",
                  tone: "critical",
                  children: "Unlink"
                })]
              })
            })]
          }, l.id))
        })]
      })
    })]
  });
});
const ErrorBoundary$8 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary5() {
  return boundary.error(useRouteError());
});
const headers$8 = (headersArgs) => boundary.headers(headersArgs);
const route17 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$8,
  action: action$8,
  default: app_matching,
  headers: headers$8,
  loader: loader$9
}, Symbol.toStringTag, { value: "Module" }));
const ENTITIES = [{
  key: "product",
  label: "Products",
  directions: ["odoo_to_shopify", "shopify_to_odoo", "both"]
}, {
  key: "inventory",
  label: "Inventory",
  directions: ["odoo_to_shopify", "shopify_to_odoo", "both"]
}, {
  key: "order",
  label: "Orders",
  directions: ["shopify_to_odoo"]
}, {
  key: "customer",
  label: "Customers",
  directions: ["odoo_to_shopify", "shopify_to_odoo", "both"]
}, {
  key: "fulfillment",
  label: "Fulfillment",
  directions: ["odoo_to_shopify"]
}, {
  key: "refund",
  label: "Refunds",
  directions: ["shopify_to_odoo"]
}, {
  key: "payout",
  label: "Payouts",
  directions: ["shopify_to_odoo"]
}, {
  key: "metafield",
  label: "Metafields",
  directions: ["odoo_to_shopify", "shopify_to_odoo", "both"]
}, {
  key: "crm",
  label: "CRM (abandoned checkouts)",
  directions: ["shopify_to_odoo"]
}];
const loader$8 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const rows = await prisma.syncSetting.findMany({
    where: {
      shopId
    }
  });
  const map = {};
  for (const r of rows) {
    const options = r.options && typeof r.options === "object" && !Array.isArray(r.options) ? r.options : {};
    map[r.entity] = {
      entity: r.entity,
      enabled: r.enabled,
      direction: r.direction,
      schedule: r.schedule ?? "realtime",
      pollEnabled: options["pollEnabled"] === true,
      dryRun: options["dryRun"] === true
    };
  }
  return {
    settings: map
  };
};
const action$7 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const saved = [];
  const only = String(form.get("only") ?? "").trim();
  for (const ent of ENTITIES) {
    if (only && ent.key !== only) continue;
    const enabled = form.get(`${ent.key}_enabled`) === "on";
    const direction = String(form.get(`${ent.key}_direction`) ?? "odoo_to_shopify");
    const schedule = String(form.get(`${ent.key}_schedule`) ?? "realtime");
    if (ent.key === "payout") {
      const existing = await prisma.syncSetting.findUnique({
        where: {
          shopId_entity: {
            shopId,
            entity: "payout"
          }
        }
      });
      const prev = existing?.options && typeof existing.options === "object" && !Array.isArray(existing.options) ? existing.options : {};
      const options = {
        ...prev,
        pollEnabled: form.get("payout_pollEnabled") === "on",
        dryRun: form.get("payout_dryRun") === "on"
      };
      await prisma.syncSetting.upsert({
        where: {
          shopId_entity: {
            shopId,
            entity: "payout"
          }
        },
        create: {
          shopId,
          entity: "payout",
          enabled,
          direction,
          schedule,
          options
        },
        update: {
          enabled,
          direction,
          schedule,
          options
        }
      });
      saved.push(ent.key);
      continue;
    }
    await prisma.syncSetting.upsert({
      where: {
        shopId_entity: {
          shopId,
          entity: ent.key
        }
      },
      create: {
        shopId,
        entity: ent.key,
        enabled,
        direction,
        schedule
      },
      update: {
        enabled,
        direction,
        schedule
      }
    });
    saved.push(ent.key);
  }
  return {
    ok: true,
    saved
  };
};
const app_settings = UNSAFE_withComponentProps(function SettingsPage() {
  const {
    settings
  } = useLoaderData();
  const actionData = useActionData();
  return /* @__PURE__ */ jsxs("s-page", {
    heading: "Sync settings",
    inlineSize: "base",
    children: [actionData?.ok === true ? /* @__PURE__ */ jsxs("s-banner", {
      tone: "success",
      children: ["Settings saved for: ", actionData.saved.join(", "), "."]
    }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
      tone: "critical",
      children: actionData.error
    }) : null, /* @__PURE__ */ jsxs(Form, {
      method: "post",
      children: [ENTITIES.map((ent) => {
        const s = settings[ent.key];
        const enabled = s?.enabled ?? false;
        const direction = s?.direction ?? ent.directions[0];
        const schedule = s?.schedule ?? "realtime";
        return /* @__PURE__ */ jsx("s-section", {
          heading: ent.label,
          children: /* @__PURE__ */ jsxs("s-stack", {
            direction: "block",
            gap: "base",
            children: [/* @__PURE__ */ jsx("s-checkbox", {
              label: `Enable ${ent.label} sync`,
              name: `${ent.key}_enabled`,
              checked: enabled
            }), /* @__PURE__ */ jsx("s-select", {
              label: "Direction",
              name: `${ent.key}_direction`,
              value: direction,
              children: ent.directions.map((d) => /* @__PURE__ */ jsx("s-option", {
                value: d,
                children: d.replace(/_/g, " → ").replace("shopify → to → odoo", "Shopify → Odoo").replace("odoo → to → shopify", "Odoo → Shopify").replace("both", "Both (two-way)")
              }, d))
            }), /* @__PURE__ */ jsxs("s-select", {
              label: "Polling schedule (worker)",
              name: `${ent.key}_schedule`,
              value: schedule,
              children: [/* @__PURE__ */ jsx("s-option", {
                value: "realtime",
                children: "Real-time (webhooks)"
              }), /* @__PURE__ */ jsx("s-option", {
                value: "15min",
                children: "Every 15 minutes"
              }), /* @__PURE__ */ jsx("s-option", {
                value: "1h",
                children: "Hourly"
              }), /* @__PURE__ */ jsx("s-option", {
                value: "6h",
                children: "Every 6 hours"
              }), /* @__PURE__ */ jsx("s-option", {
                value: "daily",
                children: "Daily (midnight)"
              }), /* @__PURE__ */ jsx("s-option", {
                value: "manual",
                children: "Manual only"
              })]
            }), ent.key === "payout" ? /* @__PURE__ */ jsxs(Fragment, {
              children: [/* @__PURE__ */ jsx("s-checkbox", {
                label: "Poll Shopify Payments payouts (needs payout read scope + protected-data approval)",
                name: "payout_pollEnabled",
                checked: s?.pollEnabled ?? false
              }), /* @__PURE__ */ jsx("s-checkbox", {
                label: "Dry-run balanced journal (no Odoo write)",
                name: "payout_dryRun",
                checked: s?.dryRun ?? false
              })]
            }) : null, /* @__PURE__ */ jsxs("s-paragraph", {
              color: "subdued",
              children: [ent.label, " changes are saved with Save all settings."]
            })]
          })
        }, ent.key);
      }), /* @__PURE__ */ jsx("s-section", {
        children: /* @__PURE__ */ jsx("s-button", {
          type: "submit",
          variant: "primary",
          children: "Save all settings"
        })
      })]
    })]
  });
});
const ErrorBoundary$7 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary6() {
  return boundary.error(useRouteError());
});
const headers$7 = (headersArgs) => boundary.headers(headersArgs);
const route18 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$7,
  action: action$7,
  default: app_settings,
  headers: headers$7,
  loader: loader$8
}, Symbol.toStringTag, { value: "Module" }));
const IMPORT_ENTITIES = ["product", "order", "customer"];
const loader$7 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({
    request
  });
  const runs = await prisma.importRun.findMany({
    where: {
      shopId
    },
    orderBy: {
      updatedAt: "desc"
    },
    take: 100
  });
  const jobs = await prisma.syncJob.findMany({
    where: {
      shopId,
      source: {
        in: ["manual", "schedule", "reconciliation"]
      },
      entityType: "import"
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 50
  });
  const scope = session.scope ?? "";
  const hasReadAllOrders = scope.split(/[,\s]+/).includes("read_all_orders");
  return {
    runs,
    jobs,
    locale,
    hasReadAllOrders
  };
};
const action$6 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const runId = String(form.get("runId") ?? "");
  if (intent === "start") {
    const entity = String(form.get("entity") ?? "product");
    if (!IMPORT_ENTITIES.includes(entity)) return {
      ok: false,
      message: "Unknown entity."
    };
    const since = String(form.get("since") ?? "").trim();
    const readAllOrders = form.get("read_all_orders") === "on" || form.get("read_all_orders") === "true";
    const scope = (await authenticate.admin(request)).session.scope ?? "";
    const hasReadAllOrders = scope.split(/[,\s]+/).includes("read_all_orders");
    const effectiveReadAll = readAllOrders && hasReadAllOrders;
    const range = {};
    if (since) range["since"] = since;
    range["readAllOrders"] = entity === "order" ? effectiveReadAll : false;
    range["note"] = range["readAllOrders"] ? "read_all_orders scope required (>60d history) — only after Shopify approval." : "orders ≤60 days with read_orders; >60d needs read_all_orders + approval.";
    const run = await prisma.importRun.create({
      data: {
        shopId,
        entity,
        range,
        status: "pending",
        progress: {
          processed: 0,
          applied: 0,
          skipped: 0,
          failed: 0,
          appliedIds: [],
          errors: []
        },
        cursor: null
      }
    });
    await enqueueSyncJob({
      shopId,
      entityType: "import",
      entityId: run.id,
      direction: "shopify_to_odoo",
      source: "schedule",
      payload: {
        runId: run.id,
        mode: "start"
      },
      operation: "import",
      idempotencyKey: `import:${shopId}:${run.id}:start`
    });
    return {
      ok: true,
      message: `Import ${entity} started (${run.id}). Worker processes schedule jobs; resumable checkpointing.`
    };
  }
  if (intent === "pause" && runId) {
    const run = await prisma.importRun.findFirst({
      where: {
        id: runId,
        shopId
      }
    });
    if (!run) return {
      ok: false,
      message: "Import run not found."
    };
    if (run.status === "running" || run.status === "pending") {
      await prisma.importRun.update({
        where: {
          id: runId
        },
        data: {
          status: "paused"
        }
      });
    }
    return {
      ok: true,
      message: `Import ${runId} paused. Resume to continue from checkpoint.`
    };
  }
  if (intent === "resume" && runId) {
    const run = await prisma.importRun.findFirst({
      where: {
        id: runId,
        shopId
      }
    });
    if (!run) return {
      ok: false,
      message: "Import run not found."
    };
    if (run.status === "cancelled" || run.status === "completed") return {
      ok: false,
      message: `Cannot resume a ${run.status} import.`
    };
    await prisma.importRun.update({
      where: {
        id: runId
      },
      data: {
        status: "running"
      }
    });
    await enqueueSyncJob({
      shopId,
      entityType: "import",
      entityId: runId,
      direction: "shopify_to_odoo",
      source: "schedule",
      payload: {
        runId,
        mode: "resume"
      },
      operation: "import",
      idempotencyKey: `import:${shopId}:${runId}:resume:${Date.now()}`
    });
    return {
      ok: true,
      message: `Import ${runId} resumed from checkpoint.`
    };
  }
  if (intent === "cancel" && runId) {
    const run = await prisma.importRun.findFirst({
      where: {
        id: runId,
        shopId
      }
    });
    if (!run) return {
      ok: false,
      message: "Import run not found."
    };
    if (run.status !== "completed" && run.status !== "cancelled") {
      await prisma.importRun.update({
        where: {
          id: runId
        },
        data: {
          status: "cancelled"
        }
      });
    }
    return {
      ok: true,
      message: `Import ${runId} cancelled.`
    };
  }
  return {
    ok: false,
    message: "Unknown intent."
  };
};
function badgeTone(status) {
  if (status === "completed") return "success";
  if (status === "failed" || status === "cancelled") return "critical";
  if (status === "paused" || status === "pending") return "warning";
  return "neutral";
}
const app_imports = UNSAFE_withComponentProps(function Imports() {
  const {
    runs,
    jobs,
    locale,
    hasReadAllOrders
  } = useLoaderData();
  const actionData = useActionData();
  const revalidator = useRevalidator();
  const [entity, setEntity] = useState("product");
  const anyActive = runs.some((r) => r.status === "running" || r.status === "pending");
  useEffect(() => {
    if (!anyActive) return;
    const id = setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, 5e3);
    return () => clearInterval(id);
  }, [anyActive, revalidator]);
  return /* @__PURE__ */ jsxs("s-page", {
    heading: t("imports.title", locale),
    children: [actionData ? /* @__PURE__ */ jsx("s-banner", {
      tone: actionData.ok ? "success" : "critical",
      children: actionData.message
    }) : null, /* @__PURE__ */ jsxs("s-section", {
      heading: t("imports.start", locale),
      children: [/* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "start"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "block",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-select", {
            label: "Entity",
            name: "entity",
            value: entity,
            onChange: (e) => setEntity(e.target.value ?? "product"),
            children: IMPORT_ENTITIES.map((e) => /* @__PURE__ */ jsx("s-option", {
              value: e,
              children: e.charAt(0).toUpperCase() + e.slice(1)
            }, e))
          }), /* @__PURE__ */ jsx("s-date-field", {
            label: "Since (optional)",
            name: "since"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Read orders older than 60 days (requires Shopify approval)",
            name: "read_all_orders",
            disabled: entity !== "order" || !hasReadAllOrders
          }), entity === "order" && !hasReadAllOrders ? /* @__PURE__ */ jsx("s-banner", {
            tone: "warning",
            children: "Orders older than 60 days require Shopify approval; only recent orders will sync."
          }) : null, /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: t("imports.startImport", locale)
          })]
        })]
      }), /* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Historical import uses Shopify Bulk Operations JSONL for products/orders/customers with a resumable", /* @__PURE__ */ jsx("code", {
          children: "ImportRun"
        }), " checkpoint (cursor + progress). Worker processes ", /* @__PURE__ */ jsx("code", {
          children: "schedule"
        }), " jobs. Orders older than 60 days require Shopify approval."]
      })]
    }), /* @__PURE__ */ jsxs("s-section", {
      heading: t("imports.runs", locale),
      children: [runs.length === 0 ? /* @__PURE__ */ jsx("s-paragraph", {
        children: t("imports.noRuns", locale)
      }) : null, runs.map((r) => {
        const p = r.progress && typeof r.progress === "object" && !Array.isArray(r.progress) ? r.progress : {};
        return /* @__PURE__ */ jsxs("s-box", {
          padding: "base",
          border: "base",
          borderRadius: "base",
          children: [/* @__PURE__ */ jsxs("s-stack", {
            direction: "inline",
            gap: "base",
            alignItems: "center",
            children: [/* @__PURE__ */ jsx("s-badge", {
              tone: badgeTone(r.status),
              children: r.status
            }), /* @__PURE__ */ jsx("s-text", {
              children: r.entity
            }), /* @__PURE__ */ jsx("s-text", {
              color: "subdued",
              children: r.id
            }), /* @__PURE__ */ jsxs("s-text", {
              children: ["processed ", p.processed ?? 0, " · applied ", p.applied ?? 0, " · failed ", p.failed ?? 0, " · skipped ", p.skipped ?? 0]
            }), /* @__PURE__ */ jsx("progress", {
              value: p.processed ?? 0,
              max: Math.max(p.processed ?? 0, p.applied ?? 0, p.failed ?? 0, p.skipped ?? 0, 1),
              style: {
                width: "100%"
              }
            }), r.cursor ? /* @__PURE__ */ jsxs("s-text", {
              color: "subdued",
              children: ["cursor ", r.cursor]
            }) : null]
          }), /* @__PURE__ */ jsxs("s-stack", {
            direction: "inline",
            gap: "base",
            children: [r.status === "running" || r.status === "pending" ? /* @__PURE__ */ jsxs(Form, {
              method: "post",
              children: [/* @__PURE__ */ jsx("input", {
                type: "hidden",
                name: "intent",
                value: "pause"
              }), /* @__PURE__ */ jsx("input", {
                type: "hidden",
                name: "runId",
                value: r.id
              }), /* @__PURE__ */ jsx("s-button", {
                type: "submit",
                variant: "secondary",
                children: t("common.pause", locale)
              })]
            }) : null, r.status === "paused" || r.status === "failed" ? /* @__PURE__ */ jsxs(Form, {
              method: "post",
              children: [/* @__PURE__ */ jsx("input", {
                type: "hidden",
                name: "intent",
                value: "resume"
              }), /* @__PURE__ */ jsx("input", {
                type: "hidden",
                name: "runId",
                value: r.id
              }), /* @__PURE__ */ jsx("s-button", {
                type: "submit",
                variant: "secondary",
                children: t("common.resume", locale)
              })]
            }) : null, r.status !== "completed" && r.status !== "cancelled" ? /* @__PURE__ */ jsxs(Form, {
              method: "post",
              children: [/* @__PURE__ */ jsx("input", {
                type: "hidden",
                name: "intent",
                value: "cancel"
              }), /* @__PURE__ */ jsx("input", {
                type: "hidden",
                name: "runId",
                value: r.id
              }), /* @__PURE__ */ jsx("s-button", {
                type: "submit",
                variant: "secondary",
                children: t("common.cancel", locale)
              })]
            }) : null]
          })]
        }, r.id);
      })]
    }), /* @__PURE__ */ jsxs("s-section", {
      heading: t("imports.scheduleJobs", locale),
      children: [jobs.length === 0 ? /* @__PURE__ */ jsx("s-paragraph", {
        children: t("imports.noJobs", locale)
      }) : null, jobs.map((j) => /* @__PURE__ */ jsxs("s-paragraph", {
        children: [j.entityId, " · ", j.status, " · ", j.source]
      }, j.id))]
    })]
  });
});
const ErrorBoundary$6 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary7() {
  return boundary.error(useRouteError());
});
const headers$6 = (headersArgs) => boundary.headers(headersArgs);
const route19 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$6,
  action: action$6,
  default: app_imports,
  headers: headers$6,
  loader: loader$7
}, Symbol.toStringTag, { value: "Module" }));
const PAGE_SIZE$1 = 50;
const loader$6 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({
    request
  });
  const shopDomain = shopId;
  const url = new URL(request.url);
  const entity = url.searchParams.get("entity") ?? "product";
  const status = url.searchParams.get("status") ?? "";
  const page = Math.max(0, Number(url.searchParams.get("page") ?? "0"));
  const where = {
    shopId,
    entityType: entity,
    ...status ? {
      status
    } : {}
  };
  const [records, total, connection] = await Promise.all([prisma.entityLink.findMany({
    where,
    orderBy: {
      lastSyncedAt: "desc"
    },
    skip: page * PAGE_SIZE$1,
    take: PAGE_SIZE$1
  }), prisma.entityLink.count({
    where
  }), prisma.odooConnection.findFirst({
    where: {
      shopId
    },
    orderBy: {
      updatedAt: "desc"
    },
    select: {
      url: true
    }
  })]);
  return {
    records,
    total,
    page,
    entity,
    status,
    locale,
    shopDomain,
    odooBaseUrl: connection?.url ?? null
  };
};
const action$5 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const linkId = String(form.get("linkId") ?? "");
  const entity = String(form.get("entity") ?? "product");
  if (intent === "sync_one" && linkId) {
    const link = await prisma.entityLink.findUnique({
      where: {
        id: linkId
      }
    });
    if (link && link.shopId === shopId) {
      const direction = link.entityType === "order" ? "shopify_to_odoo" : "odoo_to_shopify";
      await enqueueSyncJob({
        shopId,
        entityType: link.entityType,
        entityId: link.shopifyId,
        direction,
        source: "manual",
        payload: {
          direction,
          shopifyGid: link.shopifyId,
          odooId: link.odooId
        },
        operation: "upsert",
        idempotencyKey: `manual:${shopId}:${link.entityType}:${link.shopifyId}:${Date.now()}`
      });
      return {
        ok: true,
        message: `Sync queued for ${link.entityType} ${link.shopifyId}.`
      };
    }
    return {
      ok: false,
      message: "Record not found."
    };
  }
  if (intent === "delete_link" && linkId) {
    const link = await prisma.entityLink.findUnique({
      where: {
        id: linkId
      }
    });
    if (link && link.shopId === shopId) {
      await prisma.entityLink.delete({
        where: {
          id: linkId
        }
      });
      return {
        ok: true,
        message: `Unlinked ${link.entityType} ${link.shopifyId}.`
      };
    }
    return {
      ok: false,
      message: "Record not found."
    };
  }
  if (intent === "sync_all") {
    const links = await prisma.entityLink.findMany({
      where: {
        shopId,
        entityType: entity
      },
      select: {
        id: true,
        shopifyId: true,
        entityType: true,
        odooId: true
      }
    });
    const stamp = Date.now();
    for (const l of links) {
      await enqueueSyncJob({
        shopId,
        entityType: l.entityType,
        entityId: l.shopifyId,
        direction: l.entityType === "order" ? "shopify_to_odoo" : "odoo_to_shopify",
        source: "manual",
        payload: {
          direction: l.entityType === "order" ? "shopify_to_odoo" : "odoo_to_shopify",
          shopifyGid: l.shopifyId,
          odooId: l.odooId
        },
        operation: "upsert",
        idempotencyKey: `manual_bulk:${shopId}:${l.entityType}:${l.shopifyId}:${stamp}`
      });
    }
    return {
      ok: true,
      message: `${links.length} ${entity} records queued for sync.`
    };
  }
  return {
    ok: false,
    message: "Unknown intent."
  };
};
const app_records = UNSAFE_withComponentProps(function RecordsPage() {
  const {
    records,
    total,
    page,
    entity,
    status,
    locale,
    shopDomain,
    odooBaseUrl
  } = useLoaderData();
  const actionData = useActionData();
  const totalPages = Math.ceil(total / PAGE_SIZE$1);
  function odooDeepLink(odooBaseUrl2, r) {
    if (!odooBaseUrl2 || !r.odooId || !/^\d+$/.test(r.odooId)) return null;
    const model = r.odooModel ?? "";
    if (!model || model === "unknown") return null;
    const base = odooBaseUrl2.replace(/\/$/, "");
    return `${base}/web#id=${r.odooId}&model=${encodeURIComponent(model)}&view_type=form`;
  }
  function shortShopifyId(shopifyId) {
    const numeric = shopifyId.split("/").pop() ?? shopifyId;
    return numeric || shopifyId;
  }
  function adminDeepLink(shopDomain2, entityType, shopifyId) {
    const numeric = shopifyId.split("/").pop() ?? "";
    if (!/^\d+$/.test(numeric)) return `https://${shopDomain2}/admin`;
    const base = `https://${shopDomain2}/admin`;
    switch (entityType) {
      case "product":
        return `${base}/products/${numeric}`;
      case "order":
        return `${base}/orders/${numeric}`;
      case "customer":
        return `${base}/customers/${numeric}`;
      case "fulfillment":
        return `${base}/orders`;
      case "inventory":
        return `${base}/products`;
      default:
        return `${base}`;
    }
  }
  const ENTITIES2 = ["product", "inventory", "order", "customer", "fulfillment", "refund", "payout", "metafield"];
  const STATUSES = ["", "ok", "pending", "error", "unlinked"];
  return /* @__PURE__ */ jsxs("s-page", {
    heading: t("records.title", locale),
    children: [actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
      tone: "success",
      children: actionData.message
    }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
      tone: "critical",
      children: actionData.message
    }) : null, /* @__PURE__ */ jsx("s-section", {
      heading: t("common.filter", locale),
      children: /* @__PURE__ */ jsx(Form, {
        method: "get",
        children: /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-select", {
            label: "Entity",
            name: "entity",
            value: entity,
            children: ENTITIES2.map((e) => /* @__PURE__ */ jsx("s-option", {
              value: e,
              children: e.charAt(0).toUpperCase() + e.slice(1)
            }, e))
          }), /* @__PURE__ */ jsxs("s-select", {
            label: t("common.status", locale),
            name: "status",
            value: status,
            children: [/* @__PURE__ */ jsx("s-option", {
              value: "",
              children: t("common.allStatuses", locale)
            }), STATUSES.filter(Boolean).map((s) => /* @__PURE__ */ jsx("s-option", {
              value: s,
              children: s.charAt(0).toUpperCase() + s.slice(1)
            }, s))]
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: t("common.filter", locale)
          })]
        })
      })
    }), /* @__PURE__ */ jsx("s-section", {
      children: /* @__PURE__ */ jsxs(Form, {
        method: "post",
        style: {
          display: "inline"
        },
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "sync_all"
        }), /* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "entity",
          value: entity
        }), /* @__PURE__ */ jsxs("s-button", {
          type: "submit",
          variant: "secondary",
          children: [t("records.syncAll", locale), " (", entity, ")"]
        })]
      })
    }), /* @__PURE__ */ jsxs("s-section", {
      heading: `${entity.charAt(0).toUpperCase() + entity.slice(1)} records (${total} total, page ${page + 1}/${Math.max(1, totalPages)})`,
      children: [records.length === 0 ? /* @__PURE__ */ jsxs("s-empty-state", {
        heading: "No linked records yet",
        children: [/* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: t("records.noRecords", locale)
        }), /* @__PURE__ */ jsx("s-button", {
          slot: "primary-action",
          variant: "primary",
          href: "/app/connection",
          children: "Connect Odoo"
        })]
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Shopify ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Odoo ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Status"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Last synced"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Written by"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: records.map((r) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: adminDeepLink(shopDomain, entity, r.shopifyId) ? /* @__PURE__ */ jsx("s-link", {
                href: adminDeepLink(shopDomain, entity, r.shopifyId),
                target: "_blank",
                children: shortShopifyId(r.shopifyId)
              }) : shortShopifyId(r.shopifyId)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: r.odooId ?? "—"
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: r.status === "ok" ? "success" : r.status === "pending" ? "warning" : r.status === "error" ? "critical" : "neutral",
                children: r.status
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              suppressHydrationWarning: true,
              children: r.lastSyncedAt ? new Date(r.lastSyncedAt).toLocaleString() : "Never"
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: r.lastWrittenBy ?? "—"
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "sync_one"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "linkId",
                    value: r.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: "Sync"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_link"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "linkId",
                    value: r.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Unlink"
                  })]
                }), odooDeepLink(odooBaseUrl, r) ? /* @__PURE__ */ jsx("s-link", {
                  href: odooDeepLink(odooBaseUrl, r),
                  target: "_blank",
                  children: "Open in Odoo"
                }) : null]
              })
            })]
          }, r.id))
        })]
      }), /* @__PURE__ */ jsxs("s-stack", {
        direction: "inline",
        gap: "base",
        children: [page > 0 ? /* @__PURE__ */ jsxs(Form, {
          method: "get",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "entity",
            value: entity
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "status",
            value: status
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "page",
            value: String(page - 1)
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "← Previous"
          })]
        }) : null, page + 1 < totalPages ? /* @__PURE__ */ jsxs(Form, {
          method: "get",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "entity",
            value: entity
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "status",
            value: status
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "page",
            value: String(page + 1)
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "Next →"
          })]
        }) : null]
      })]
    })]
  });
});
const ErrorBoundary$5 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary8() {
  return boundary.error(useRouteError());
});
const headers$5 = (headersArgs) => boundary.headers(headersArgs);
const route20 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$5,
  action: action$5,
  default: app_records,
  headers: headers$5,
  loader: loader$6
}, Symbol.toStringTag, { value: "Module" }));
const loader$5 = async ({
  request
}) => {
  await authenticate.admin(request);
  return {};
};
const app_reports = UNSAFE_withComponentProps(function Reports() {
  const base = "/app/reports.csv";
  return /* @__PURE__ */ jsx("s-page", {
    heading: "CSV reports",
    inlineSize: "small",
    children: /* @__PURE__ */ jsx("s-section", {
      heading: "Download reports",
      subheading: "Tenant-scoped CSV exports; counts match the database.",
      children: /* @__PURE__ */ jsxs("s-stack", {
        direction: "block",
        gap: "base",
        children: [/* @__PURE__ */ jsx("s-button", {
          variant: "secondary",
          href: `${base}?type=sync-jobs`,
          children: "Sync jobs"
        }), /* @__PURE__ */ jsx("s-button", {
          variant: "secondary",
          href: `${base}?type=sync-logs`,
          children: "Sync logs"
        }), /* @__PURE__ */ jsx("s-button", {
          variant: "secondary",
          href: `${base}?type=entity-links`,
          children: "Entity links"
        }), /* @__PURE__ */ jsx("s-button", {
          variant: "secondary",
          href: `${base}?type=conflicts`,
          children: "Conflicts"
        }), /* @__PURE__ */ jsx("s-button", {
          variant: "secondary",
          href: `${base}?type=imports`,
          children: "Import runs"
        })]
      })
    })
  });
});
const route21 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: app_reports,
  loader: loader$5
}, Symbol.toStringTag, { value: "Module" }));
const loader$4 = async ({
  request
}) => {
  const {
    admin,
    session
  } = await authenticate.admin(request);
  const locale = resolveLocale({
    request
  });
  const shopId = session.shop;
  const res = await admin.graphql(`#graphql
    query OdooConnectorShop {
      shop { name myshopifyDomain plan { publicDisplayName partnerDevelopment shopifyPlus } }
    }`);
  const json2 = await res.json();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1e3);
  const sinceHeartbeat = new Date(Date.now() - 60 * 1e3);
  const [connection, pendingJobs, failedJobsLast24h, links, taxMapped, auditRun, webhookCount, recentErrors, workerHeartbeat] = await Promise.all([prisma.odooConnection.findFirst({
    where: {
      shopId
    },
    orderBy: {
      updatedAt: "desc"
    }
  }), prisma.syncJob.count({
    where: {
      shopId,
      status: "pending"
    }
  }), prisma.syncJob.count({
    where: {
      shopId,
      status: {
        in: ["failed", "dead_letter"]
      },
      updatedAt: {
        gte: since
      }
    }
  }), prisma.entityLink.groupBy({
    by: ["entityType"],
    where: {
      shopId
    },
    _count: {
      _all: true
    }
  }), prisma.taxMapping.count({
    where: {
      shopId,
      enabled: true
    }
  }), prisma.auditRun.count({
    where: {
      shopId
    }
  }), prisma.webhookEvent.count({
    where: {
      shopId,
      receivedAt: {
        gte: since
      }
    }
  }), prisma.syncLog.findMany({
    where: {
      shopId,
      level: {
        in: ["warn", "error"]
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 10
  }), prisma.workerHeartbeat.findMany({
    where: {
      lastBeatAt: {
        gte: sinceHeartbeat
      }
    },
    orderBy: {
      lastBeatAt: "desc"
    },
    take: 1
  })]);
  const connected = connection?.status === "ok";
  return {
    shop: json2.data?.shop ?? null,
    shopId,
    locale,
    connectionStatus: connection?.status ?? "unconfigured",
    connected,
    pendingJobs,
    failedJobsLast24h,
    links,
    taxMapped,
    auditRun,
    webhooksOk: connected && webhookCount > 0,
    webhookCount,
    workerActive: workerHeartbeat.length > 0,
    workerLastBeatAt: workerHeartbeat[0]?.lastBeatAt.toISOString() ?? null,
    recentErrors: recentErrors.map((e) => ({
      id: e.id,
      level: e.level,
      message: e.message,
      entity: e.entity,
      createdAt: e.createdAt.toISOString()
    }))
  };
};
const action$4 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const links = await prisma.entityLink.findMany({
    where: {
      shopId
    },
    take: 500
  });
  const stamp = Date.now();
  let queued = 0;
  for (const l of links) {
    const direction = l.entityType === "order" ? "shopify_to_odoo" : "odoo_to_shopify";
    await enqueueSyncJob({
      shopId,
      entityType: l.entityType,
      entityId: l.shopifyId,
      direction,
      source: "manual",
      payload: {
        direction,
        shopifyGid: l.shopifyId,
        odooId: l.odooId
      },
      operation: "upsert",
      idempotencyKey: `sync_now:${shopId}:${l.entityType}:${l.shopifyId}:${stamp}`
    });
    queued += 1;
  }
  return {
    ok: true,
    queued
  };
};
function connectionBadge(status, connected) {
  if (connected) return {
    label: "Connected",
    tone: "success"
  };
  if (status === "error") return {
    label: "Error",
    tone: "critical"
  };
  return {
    label: "Not set up",
    tone: "warning"
  };
}
const app__index = UNSAFE_withComponentProps(function Index() {
  const d = useLoaderData();
  const odooBadge = connectionBadge(d.connectionStatus, d.connected);
  const revalidator = useRevalidator();
  useEffect(() => {
    if (revalidator.state === "idle") revalidator.revalidate();
  }, []);
  useEffect(() => {
    if (!d.pendingJobs || d.pendingJobs === 0) return;
    const id = setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, 15e3);
    return () => clearInterval(id);
  }, [d.pendingJobs, revalidator]);
  const setupChecks = [{
    label: t("home.connectOdoo", d.locale),
    done: d.connected,
    href: "/app/connection",
    action: "Connect"
  }, {
    label: t("home.runAudit", d.locale),
    done: d.connected && d.auditRun > 0,
    href: "/app/audit",
    action: "Run audit"
  }, {
    label: t("home.mapTaxes", d.locale),
    done: d.connected && d.taxMapped > 0,
    href: "/app/mappings",
    action: t("home.mapTaxes", d.locale)
  }, {
    label: "Verify webhooks",
    done: d.webhooksOk,
    href: "/app/status",
    action: "Review status"
  }];
  return /* @__PURE__ */ jsxs("s-page", {
    heading: t("home.title", d.locale),
    children: [/* @__PURE__ */ jsx("s-badge", {
      slot: "accessory",
      tone: d.connected ? "success" : "warning",
      children: d.connected ? t("status.connected", d.locale) : t("home.connectOdoo", d.locale)
    }), /* @__PURE__ */ jsx("s-button", {
      slot: "primary-action",
      variant: "primary",
      href: d.connected ? "/app/status" : "/app/connection",
      children: d.connected ? "View sync status" : "Connect Odoo"
    }), /* @__PURE__ */ jsx("s-button", {
      slot: "secondary-actions",
      variant: "secondary",
      href: "/app/settings",
      children: "Sync settings"
    }), /* @__PURE__ */ jsx("s-button", {
      slot: "secondary-actions",
      variant: "secondary",
      href: "/app/logs",
      children: "Open logs"
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Actions",
      children: /* @__PURE__ */ jsxs("s-stack", {
        direction: "inline",
        gap: "base",
        children: [/* @__PURE__ */ jsx("s-button", {
          type: "button",
          variant: "secondary",
          onClick: () => revalidator.revalidate(),
          children: "Refresh"
        }), /* @__PURE__ */ jsx(Form, {
          method: "post",
          children: /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "Queue full sync"
          })
        })]
      })
    }), !d.connected ? /* @__PURE__ */ jsxs("s-banner", {
      slot: "supplemental-start",
      tone: "warning",
      heading: t("home.connectOdoo", d.locale),
      children: [t("home.connectOdoo", d.locale), ". ", /* @__PURE__ */ jsx("s-link", {
        href: "/app/connection",
        children: "Open connection settings"
      })]
    }) : null, /* @__PURE__ */ jsx("s-section", {
      heading: "Store",
      subheading: "Shopify and Odoo connection status.",
      children: /* @__PURE__ */ jsxs("s-stack", {
        direction: "block",
        gap: "base",
        children: [/* @__PURE__ */ jsx("s-paragraph", {
          children: d.shop?.name ? `Shopify: ${d.shop.name} (${d.shop.myshopifyDomain ?? d.shopId})` : `Shopify: ${d.shopId}`
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          alignItems: "center",
          children: [/* @__PURE__ */ jsx("s-text", {
            color: "subdued",
            children: "Odoo"
          }), /* @__PURE__ */ jsx("s-badge", {
            tone: odooBadge.tone,
            children: odooBadge.label
          })]
        }), /* @__PURE__ */ jsxs("s-paragraph", {
          color: "subdued",
          children: [t("home.plan", d.locale), ": ", d.shop?.plan?.publicDisplayName ?? "—", d.shop?.plan?.shopifyPlus ? ` · ${t("home.shopifyPlus", d.locale)}` : ""]
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          alignItems: "center",
          children: [/* @__PURE__ */ jsx("s-text", {
            color: "subdued",
            children: "Worker"
          }), /* @__PURE__ */ jsx("s-badge", {
            tone: d.workerActive ? "success" : "critical",
            children: d.workerActive ? "Active" : "Stopped"
          }), d.workerLastBeatAt ? /* @__PURE__ */ jsxs("s-text", {
            color: "subdued",
            children: ["last check ", d.workerLastBeatAt]
          }) : null]
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: t("home.setupChecklist", d.locale),
      subheading: "Finish setup to start syncing products, inventory, orders, customers, fulfillment, and accounting.",
      children: /* @__PURE__ */ jsx("s-stack", {
        direction: "block",
        gap: "base",
        children: setupChecks.map((check) => /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          alignItems: "center",
          children: [/* @__PURE__ */ jsx("s-badge", {
            tone: check.done ? "success" : "warning",
            children: check.done ? "Done" : "To do"
          }), /* @__PURE__ */ jsx("s-text", {
            children: check.label
          }), check.done ? null : /* @__PURE__ */ jsx("s-link", {
            href: check.href,
            children: check.action
          })]
        }, check.label))
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Sync health",
      subheading: "Queue, webhook, mapping, and audit status.",
      children: /* @__PURE__ */ jsxs("s-grid", {
        gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        gap: "base",
        children: [/* @__PURE__ */ jsx("s-link", {
          href: "/app/records",
          children: /* @__PURE__ */ jsx("s-box", {
            padding: "base",
            border: "base",
            borderRadius: "base",
            background: "subdued",
            children: /* @__PURE__ */ jsxs("s-stack", {
              direction: "block",
              gap: "base",
              children: [/* @__PURE__ */ jsx("s-paragraph", {
                color: "subdued",
                children: t("home.pendingJobs", d.locale)
              }), /* @__PURE__ */ jsx("s-heading", {
                children: d.pendingJobs
              })]
            })
          })
        }), /* @__PURE__ */ jsx("s-link", {
          href: "/app/logs?level=error",
          children: /* @__PURE__ */ jsx("s-box", {
            padding: "base",
            border: "base",
            borderRadius: "base",
            background: "subdued",
            children: /* @__PURE__ */ jsxs("s-stack", {
              direction: "block",
              gap: "base",
              children: [/* @__PURE__ */ jsx("s-paragraph", {
                color: "subdued",
                children: "Failed last 24h"
              }), /* @__PURE__ */ jsx("s-heading", {
                children: d.failedJobsLast24h
              }), /* @__PURE__ */ jsx("s-badge", {
                tone: d.failedJobsLast24h ? "critical" : "success",
                children: d.failedJobsLast24h ? "Needs review" : "Healthy"
              })]
            })
          })
        }), /* @__PURE__ */ jsx("s-link", {
          href: "/app/status",
          children: /* @__PURE__ */ jsx("s-box", {
            padding: "base",
            border: "base",
            borderRadius: "base",
            background: "subdued",
            children: /* @__PURE__ */ jsxs("s-stack", {
              direction: "block",
              gap: "base",
              children: [/* @__PURE__ */ jsx("s-paragraph", {
                color: "subdued",
                children: "Webhooks last 24h"
              }), /* @__PURE__ */ jsx("s-heading", {
                children: d.webhookCount
              }), /* @__PURE__ */ jsx("s-badge", {
                tone: d.webhooksOk ? "success" : "warning",
                children: d.webhooksOk ? "Receiving" : "None seen"
              })]
            })
          })
        }), /* @__PURE__ */ jsx("s-link", {
          href: "/app/mappings",
          children: /* @__PURE__ */ jsx("s-box", {
            padding: "base",
            border: "base",
            borderRadius: "base",
            background: "subdued",
            children: /* @__PURE__ */ jsxs("s-stack", {
              direction: "block",
              gap: "base",
              children: [/* @__PURE__ */ jsx("s-paragraph", {
                color: "subdued",
                children: "Tax mappings"
              }), /* @__PURE__ */ jsx("s-heading", {
                children: d.taxMapped
              })]
            })
          })
        }), /* @__PURE__ */ jsx("s-link", {
          href: "/app/audit",
          children: /* @__PURE__ */ jsx("s-box", {
            padding: "base",
            border: "base",
            borderRadius: "base",
            background: "subdued",
            children: /* @__PURE__ */ jsxs("s-stack", {
              direction: "block",
              gap: "base",
              children: [/* @__PURE__ */ jsx("s-paragraph", {
                color: "subdued",
                children: "Audit runs"
              }), /* @__PURE__ */ jsx("s-heading", {
                children: d.auditRun
              })]
            })
          })
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Linked records",
      subheading: "EntityLink counts by entity.",
      children: d.links.length === 0 ? /* @__PURE__ */ jsxs("s-empty-state", {
        heading: "No linked records yet",
        children: [/* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Links appear after a sync runs. Run an audit or start sync to populate."
        }), /* @__PURE__ */ jsx("s-button", {
          slot: "primary-action",
          variant: "primary",
          href: d.connected ? "/app/audit" : "/app/connection",
          children: d.connected ? "Run audit" : "Connect Odoo"
        })]
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Count"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: d.links.map((l) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: l.entityType
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: l._count._all
            })]
          }, l.entityType))
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Recent errors",
      subheading: "Latest warnings and errors across sync.",
      children: d.recentErrors.length === 0 ? /* @__PURE__ */ jsxs("s-empty-state", {
        heading: "No recent errors",
        children: [/* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Sync issues will appear here. Review all entries in logs."
        }), /* @__PURE__ */ jsx("s-button", {
          slot: "primary-action",
          variant: "primary",
          href: "/app/logs",
          children: "Open logs"
        })]
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Level"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Message"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "When"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: d.recentErrors.map((e) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: e.level === "error" ? "critical" : "warning",
                children: e.level
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: e.entity ?? "—"
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: e.message
            }), /* @__PURE__ */ jsx("s-table-cell", {
              suppressHydrationWarning: true,
              children: new Date(e.createdAt).toLocaleString()
            })]
          }, e.id))
        })]
      })
    })]
  });
});
const ErrorBoundary$4 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary9() {
  return boundary.error(useRouteError());
});
const headers$4 = (headersArgs) => boundary.headers(headersArgs);
const route22 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$4,
  action: action$4,
  default: app__index,
  headers: headers$4,
  loader: loader$4
}, Symbol.toStringTag, { value: "Module" }));
const loader$3 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const locale = resolveLocale({
    request
  });
  const shopId = session.shop;
  const lastSyncs = await prisma.syncJob.groupBy({
    by: ["entityType"],
    where: {
      shopId,
      status: "completed"
    },
    _max: {
      finishedAt: true
    }
  });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1e3);
  const errorCounts = await prisma.syncJob.groupBy({
    by: ["entityType"],
    where: {
      shopId,
      status: "failed",
      createdAt: {
        gte: since
      }
    },
    _count: {
      id: true
    }
  });
  const pendingCount = await prisma.syncJob.count({
    where: {
      shopId,
      status: {
        in: ["pending", "running"]
      }
    }
  });
  let redisQueueDepth = null;
  try {
    const {
      getSyncQueue: getSyncQueue2
    } = await Promise.resolve().then(() => webhooks_runtime_server);
    const q = await getSyncQueue2();
    redisQueueDepth = await q.size();
  } catch {
    redisQueueDepth = null;
  }
  const sinceHeartbeat = new Date(Date.now() - 60 * 1e3);
  const workerHeartbeat = await prisma.workerHeartbeat.findMany({
    where: {
      lastBeatAt: {
        gte: sinceHeartbeat
      }
    },
    orderBy: {
      lastBeatAt: "desc"
    },
    take: 10
  });
  const connection = await prisma.odooConnection.findFirst({
    where: {
      shopId
    },
    orderBy: {
      updatedAt: "desc"
    },
    select: {
      status: true,
      version: true,
      adapter: true,
      lastCheckedAt: true,
      url: true
    }
  });
  const errorMap = {};
  for (const e of errorCounts) errorMap[e.entityType] = e._count.id;
  const syncMap = {};
  for (const s of lastSyncs) syncMap[s.entityType] = s._max.finishedAt?.toISOString() ?? null;
  const entities = ["product", "inventory", "order", "customer", "fulfillment", "refund", "payout"];
  return {
    locale,
    connection,
    pendingCount,
    queueDepth: pendingCount,
    redisQueueDepth,
    workerHeartbeat: workerHeartbeat.map((w) => ({
      workerId: w.workerId,
      status: w.status,
      lastBeatAt: w.lastBeatAt.toISOString()
    })),
    entities: entities.map((e) => ({
      name: e,
      lastSync: syncMap[e] ?? null,
      errors24h: errorMap[e] ?? 0
    }))
  };
};
const action$3 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "start_worker") {
    const {
      spawn
    } = await import("node:child_process");
    const cwd = new URL("../../..", import.meta.url).pathname;
    const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["tsx", "scripts/worker.ts"], {
      cwd,
      detached: true,
      stdio: "ignore",
      env: process.env
    });
    child.unref();
    return {
      ok: true,
      message: `Worker spawn requested (pid ${child.pid ?? "?"}).`
    };
  }
  return {
    ok: true,
    message: "ok"
  };
};
const app_status = UNSAFE_withComponentProps(function StatusPage() {
  const {
    connection,
    queueDepth,
    redisQueueDepth,
    workerHeartbeat,
    entities,
    pendingCount: _pendingCount,
    locale
  } = useLoaderData();
  const connOk = connection?.status === "ok";
  const workerActive = workerHeartbeat.length > 0;
  const errors24h = entities.reduce((sum, e) => sum + e.errors24h, 0);
  const overallHealth = connOk && workerActive && errors24h === 0 ? "Healthy" : connOk || workerActive ? "Needs review" : "Stopped";
  return /* @__PURE__ */ jsxs("s-page", {
    heading: t("status.title", locale),
    children: [/* @__PURE__ */ jsx("s-badge", {
      slot: "accessory",
      tone: overallHealth === "Healthy" ? "success" : overallHealth === "Needs review" ? "warning" : "critical",
      children: overallHealth
    }), /* @__PURE__ */ jsx("s-button", {
      slot: "secondary-actions",
      variant: "secondary",
      href: "/app/audit",
      children: "Run audit"
    }), /* @__PURE__ */ jsx("s-button", {
      slot: "secondary-actions",
      variant: "secondary",
      href: "/app/conflicts",
      children: "Conflicts"
    }), /* @__PURE__ */ jsx("s-section", {
      children: /* @__PURE__ */ jsxs("s-stack", {
        direction: "inline",
        gap: "base",
        children: [/* @__PURE__ */ jsxs(Form, {
          method: "post",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "intent",
            value: "refresh"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "Refresh"
          })]
        }), /* @__PURE__ */ jsxs(Form, {
          method: "post",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "intent",
            value: "start_worker"
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "Start worker"
          })]
        }), /* @__PURE__ */ jsx("s-link", {
          href: "/app/logs",
          children: "View logs"
        })]
      })
    }), /* @__PURE__ */ jsx("s-section", {
      heading: t("status.connection", locale),
      children: connOk ? /* @__PURE__ */ jsxs("s-banner", {
        tone: "success",
        children: [t("status.connected", locale), " · Odoo ", connection?.version ?? "?", " · ", connection?.adapter, " · ", connection?.url, connection?.lastCheckedAt ? ` · checked ${new Date(connection.lastCheckedAt).toLocaleString()}` : ""]
      }) : /* @__PURE__ */ jsx("s-banner", {
        tone: "critical",
        children: connection ? `Odoo connection error — go to Connection to fix.` : "No Odoo connection configured — go to Connection to set up."
      })
    }), /* @__PURE__ */ jsxs("s-section", {
      heading: t("status.queue", locale),
      children: [/* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Jobs pending in app DB: ", /* @__PURE__ */ jsx("strong", {
          children: queueDepth
        }), " (pending + running)"]
      }), redisQueueDepth != null ? /* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Redis queue depth: ", /* @__PURE__ */ jsx("strong", {
          children: redisQueueDepth
        }), " (ready + in-flight + delayed)"]
      }) : null, /* @__PURE__ */ jsxs("s-paragraph", {
        children: ["Worker: ", /* @__PURE__ */ jsx("s-badge", {
          tone: workerActive ? "success" : "critical",
          children: workerActive ? "Active" : "Stopped"
        })]
      }), /* @__PURE__ */ jsx("s-paragraph", {
        color: "subdued",
        children: workerActive ? workerHeartbeat.map((w) => `worker ${w.workerId}; status ${w.status}; last check ${w.lastBeatAt}`).join(", ") : t("status.noWorker", locale)
      })]
    }), /* @__PURE__ */ jsx("s-section", {
      heading: t("status.perEntity", locale),
      children: /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: t("common.entity", locale)
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: t("status.lastSynced", locale)
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: t("status.errors24h", locale)
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: entities.map((e) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: e.name.charAt(0).toUpperCase() + e.name.slice(1)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              suppressHydrationWarning: true,
              children: e.lastSync ? new Date(e.lastSync).toLocaleString() : t("common.never", locale)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(e.errors24h)
            })]
          }, e.name))
        })]
      })
    })]
  });
});
const ErrorBoundary$3 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary10() {
  return boundary.error(useRouteError());
});
const headers$3 = (headersArgs) => boundary.headers(headersArgs);
const route23 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$3,
  action: action$3,
  default: app_status,
  headers: headers$3,
  loader: loader$3
}, Symbol.toStringTag, { value: "Module" }));
const loader$2 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const runs = await prisma.auditRun.findMany({
    where: {
      shopId
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 5
  });
  return {
    runs
  };
};
const action$2 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "start_audit") {
    const run = await prisma.auditRun.create({
      data: {
        shopId,
        mode: "read_only",
        status: "pending",
        summary: {},
        findings: []
      }
    });
    await enqueueSyncJob({
      shopId,
      entityType: "audit",
      entityId: run.id,
      direction: "read_only",
      source: "manual",
      payload: {
        type: "audit",
        runId: run.id,
        mode: "read_only"
      },
      idempotencyKey: `audit:${shopId}:${run.id}`
    });
    return {
      ok: true,
      message: `Audit run ${run.id} started (read-only — no data will be written).`
    };
  }
  if (intent === "cancel_audit") {
    const runId = String(form.get("runId") ?? "");
    const run = await prisma.auditRun.findFirst({
      where: {
        id: runId,
        shopId
      }
    });
    if (!run) return {
      ok: false,
      message: "Audit run not found."
    };
    if (run.status === "pending" || run.status === "running") {
      await prisma.auditRun.update({
        where: {
          id: runId
        },
        data: {
          status: "cancelled"
        }
      });
    }
    return {
      ok: true,
      message: `Audit ${runId} cancelled.`
    };
  }
  return {
    ok: false,
    message: "Unknown intent."
  };
};
const app_audit = UNSAFE_withComponentProps(function AuditPage() {
  const {
    runs
  } = useLoaderData();
  const actionData = useActionData();
  return /* @__PURE__ */ jsxs("s-page", {
    heading: "Audit — read-only first-sync review",
    children: [/* @__PURE__ */ jsxs("s-section", {
      heading: "About the audit",
      children: [/* @__PURE__ */ jsx("s-paragraph", {
        children: "The audit reads both Shopify and Odoo without writing anything. It checks for: unmatched products, missing tax or journal mappings, SKU duplicates, price/stock discrepancies, unsupported variant counts, missing Odoo modules, and partner duplicates. Run it before enabling live sync for the first time."
      }), actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
        tone: "success",
        children: actionData.message
      }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
        tone: "critical",
        children: actionData.message
      }) : null, /* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "start_audit"
        }), /* @__PURE__ */ jsx("s-button", {
          type: "submit",
          variant: "primary",
          children: "Start read-only audit"
        })]
      })]
    }), runs.length === 0 ? /* @__PURE__ */ jsx("s-section", {
      heading: "No audit runs yet",
      children: /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No audit runs yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Run a read-only audit before enabling live sync."
        })
      })
    }) : runs.map((run) => {
      const findings = Array.isArray(run.findings) ? run.findings : [];
      const summary = run.summary;
      return /* @__PURE__ */ jsxs("s-section", {
        heading: `Audit ${run.id.slice(0, 8)} · ${run.status}`,
        children: [run.status === "pending" || run.status === "running" ? /* @__PURE__ */ jsxs(Fragment, {
          children: [/* @__PURE__ */ jsxs("s-banner", {
            tone: "info",
            children: ["Audit is ", run.status, "… refresh to check progress."]
          }), /* @__PURE__ */ jsxs(Form, {
            method: "post",
            style: {
              display: "inline"
            },
            children: [/* @__PURE__ */ jsx("input", {
              type: "hidden",
              name: "intent",
              value: "cancel_audit"
            }), /* @__PURE__ */ jsx("input", {
              type: "hidden",
              name: "runId",
              value: run.id
            }), /* @__PURE__ */ jsx("s-button", {
              type: "submit",
              variant: "secondary",
              children: "Cancel audit"
            })]
          })]
        }) : null, run.status === "completed" ? /* @__PURE__ */ jsxs("s-banner", {
          tone: "success",
          children: ["Audit complete. Findings: ", findings.length, ".", summary["productCount"] != null ? ` Products checked: ${String(summary["productCount"])}.` : "", summary["orderCount"] != null ? ` Orders checked: ${String(summary["orderCount"])}.` : ""]
        }) : null, run.status === "failed" ? /* @__PURE__ */ jsx("s-banner", {
          tone: "critical",
          children: "Audit failed. Check Logs for details."
        }) : null, findings.length > 0 ? /* @__PURE__ */ jsxs(Fragment, {
          children: [/* @__PURE__ */ jsx("s-paragraph", {
            children: /* @__PURE__ */ jsx("s-link", {
              href: `/app/reports.csv?type=audit-findings&runId=${run.id}`,
              children: "Export findings CSV"
            })
          }), /* @__PURE__ */ jsxs("s-table", {
            children: [/* @__PURE__ */ jsxs("s-table-header-row", {
              children: [/* @__PURE__ */ jsx("s-table-header", {
                listSlot: "primary",
                children: "Severity"
              }), /* @__PURE__ */ jsx("s-table-header", {
                children: "Entity"
              }), /* @__PURE__ */ jsx("s-table-header", {
                children: "Type"
              }), /* @__PURE__ */ jsx("s-table-header", {
                children: "Message"
              })]
            }), /* @__PURE__ */ jsx("s-table-body", {
              children: findings.map((f, index) => /* @__PURE__ */ jsxs("s-table-row", {
                children: [/* @__PURE__ */ jsx("s-table-cell", {
                  children: /* @__PURE__ */ jsx("s-badge", {
                    tone: f.severity === "error" ? "critical" : f.severity === "warning" ? "warning" : "neutral",
                    children: f.severity
                  })
                }), /* @__PURE__ */ jsx("s-table-cell", {
                  children: f.entity ?? "—"
                }), /* @__PURE__ */ jsx("s-table-cell", {
                  children: f.type
                }), /* @__PURE__ */ jsx("s-table-cell", {
                  children: f.message.slice(0, 150)
                })]
              }, `${run.id}-${index}`))
            })]
          })]
        }) : run.status === "completed" ? /* @__PURE__ */ jsx("s-paragraph", {
          children: "No issues found — ready to enable sync."
        }) : null]
      }, run.id);
    })]
  });
});
const ErrorBoundary$2 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary11() {
  return boundary.error(useRouteError());
});
const headers$2 = (headersArgs) => boundary.headers(headersArgs);
const route24 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$2,
  action: action$2,
  default: app_audit,
  headers: headers$2,
  loader: loader$2
}, Symbol.toStringTag, { value: "Module" }));
const loader$1 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const [settings, ruleSets] = await Promise.all([prisma.syncSetting.findMany({
    where: {
      shopId
    },
    orderBy: {
      entity: "asc"
    }
  }), prisma.ruleSet.findMany({
    where: {
      shopId
    },
    orderBy: [{
      entity: "asc"
    }, {
      priority: "asc"
    }]
  })]);
  return {
    settings,
    ruleSets
  };
};
const RULE_ENTITIES = ["order", "product"];
const EXAMPLE_DEFINITION = JSON.stringify({
  conditions: {
    field: "totalPrice",
    op: "gt",
    value: 100
  },
  actions: [{
    type: "add_tag",
    tag: "vip"
  }]
}, null, 2);
const action$1 = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  try {
    if (intent === "create_rule" || intent === "update_rule") {
      const name = String(form.get("name") ?? "").trim();
      const entity = String(form.get("entity") ?? "order");
      const enabled = form.get("enabled") === "on" || form.get("enabled") === "true";
      const priority = Number.parseInt(String(form.get("priority") ?? "100"), 10);
      const definitionRaw = String(form.get("definition") ?? "").trim();
      if (!name) return {
        ok: false,
        error: "Rule name is required."
      };
      if (!RULE_ENTITIES.includes(entity)) return {
        ok: false,
        error: "Entity must be order or product."
      };
      let definition;
      try {
        definition = JSON.parse(definitionRaw);
      } catch {
        return {
          ok: false,
          error: "Definition must be valid JSON."
        };
      }
      const d = definition && typeof definition === "object" ? definition : {};
      if (!("conditions" in d) || !Array.isArray(d["actions"])) return {
        ok: false,
        error: "Definition needs `conditions` and `actions` (array)."
      };
      if (intent === "create_rule") {
        await prisma.ruleSet.create({
          data: {
            shopId,
            entity,
            name,
            definition,
            enabled,
            priority: Number.isFinite(priority) ? priority : 100
          }
        });
        return {
          ok: true,
          message: `Rule "${name}" created.`
        };
      }
      const id = String(form.get("id") ?? "");
      if (!id) return {
        ok: false,
        error: "Missing rule id."
      };
      await prisma.ruleSet.updateMany({
        where: {
          id,
          shopId
        },
        data: {
          entity,
          name,
          definition,
          enabled,
          priority: Number.isFinite(priority) ? priority : 100
        }
      });
      return {
        ok: true,
        message: `Rule "${name}" updated.`
      };
    }
    if (intent === "delete_rule") {
      const id = String(form.get("id") ?? "");
      await prisma.ruleSet.deleteMany({
        where: {
          id,
          shopId
        }
      });
      return {
        ok: true,
        message: "Rule deleted."
      };
    }
    if (intent === "toggle_rule") {
      const id = String(form.get("id") ?? "");
      const enabled = String(form.get("enabled") ?? "true") === "true";
      await prisma.ruleSet.updateMany({
        where: {
          id,
          shopId
        },
        data: {
          enabled
        }
      });
      return {
        ok: true,
        message: enabled ? "Rule enabled." : "Rule disabled."
      };
    }
    return {
      ok: false,
      error: "Unknown intent."
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Failed."
    };
  }
};
const app_rules = UNSAFE_withComponentProps(function Rules() {
  const {
    ruleSets
  } = useLoaderData();
  const actionData = useActionData();
  return /* @__PURE__ */ jsxs("s-page", {
    heading: "Rules",
    children: [actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
      tone: "success",
      children: actionData.message
    }) : null, actionData?.ok === false ? /* @__PURE__ */ jsx("s-banner", {
      tone: "critical",
      children: actionData.error
    }) : null, /* @__PURE__ */ jsxs("s-section", {
      heading: "Order / product rule sets",
      subheading: "JSON conditions (and/or/not + ops) + actions. Applied by the rules engine before sync.",
      children: [/* @__PURE__ */ jsxs(Form, {
        method: "post",
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "create_rule"
        }), /* @__PURE__ */ jsxs("s-stack", {
          direction: "block",
          gap: "base",
          children: [/* @__PURE__ */ jsx("s-text-field", {
            label: "Name",
            name: "name",
            required: true
          }), /* @__PURE__ */ jsx("s-select", {
            label: "Entity",
            name: "entity",
            children: RULE_ENTITIES.map((e) => /* @__PURE__ */ jsx("s-option", {
              value: e,
              children: e
            }, e))
          }), /* @__PURE__ */ jsx("s-number-field", {
            label: "Priority (lower runs first)",
            name: "priority",
            value: "100"
          }), /* @__PURE__ */ jsx("s-checkbox", {
            label: "Enabled",
            name: "enabled",
            checked: true
          }), /* @__PURE__ */ jsx("s-text-area", {
            label: "Definition (JSON)",
            name: "definition",
            placeholder: EXAMPLE_DEFINITION,
            rows: 8,
            required: true
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "primary",
            children: "Add rule"
          })]
        })]
      }), ruleSets.length > 0 ? /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Name"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Priority"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Enabled"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Definition"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Actions"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: ruleSets.map((r) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: r.name
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: r.entity
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(r.priority)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: r.enabled ? "success" : "neutral",
                children: r.enabled ? "on" : "off"
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("code", {
                children: JSON.stringify(r.definition).slice(0, 120)
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs("s-stack", {
                direction: "inline",
                gap: "base",
                children: [/* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "toggle_rule"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: r.id
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "enabled",
                    value: r.enabled ? "false" : "true"
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    children: r.enabled ? "Disable" : "Enable"
                  })]
                }), /* @__PURE__ */ jsxs(Form, {
                  method: "post",
                  children: [/* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "intent",
                    value: "delete_rule"
                  }), /* @__PURE__ */ jsx("input", {
                    type: "hidden",
                    name: "id",
                    value: r.id
                  }), /* @__PURE__ */ jsx("s-button", {
                    type: "submit",
                    variant: "secondary",
                    tone: "critical",
                    children: "Delete"
                  })]
                })]
              })
            })]
          }, r.id))
        })]
      }) : /* @__PURE__ */ jsx("s-empty-state", {
        heading: "No rule sets yet",
        children: /* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "Add one above. Defaults apply."
        })
      })]
    }), /* @__PURE__ */ jsx("s-section", {
      heading: "Sync rules",
      subheading: "Configured per entity. Defaults apply when no row exists.",
      children: /* @__PURE__ */ jsx("s-button", {
        variant: "secondary",
        href: "/app/settings",
        children: "Sync settings"
      })
    })]
  });
});
const ErrorBoundary$1 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary12() {
  return boundary.error(useRouteError());
});
const headers$1 = (headersArgs) => boundary.headers(headersArgs);
const route25 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary$1,
  action: action$1,
  default: app_rules,
  headers: headers$1,
  loader: loader$1
}, Symbol.toStringTag, { value: "Module" }));
const PAGE_SIZE = 50;
const loader = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({
    request
  });
  const url = new URL(request.url);
  const entity = url.searchParams.get("entity") ?? "";
  const level = url.searchParams.get("level") ?? "";
  const time = url.searchParams.get("time") ?? "";
  const page = Math.max(0, Number(url.searchParams.get("page") ?? "0"));
  const now = Date.now();
  const since = time === "1h" ? new Date(now - 60 * 60 * 1e3) : time === "24h" ? new Date(now - 24 * 60 * 60 * 1e3) : time === "7d" ? new Date(now - 7 * 24 * 60 * 60 * 1e3) : null;
  const where = {
    shopId,
    ...entity ? {
      entity
    } : {},
    ...level ? {
      level
    } : {},
    ...since ? {
      createdAt: {
        gte: since
      }
    } : {}
  };
  const [logs, total] = await Promise.all([prisma.syncLog.findMany({
    where,
    orderBy: {
      createdAt: "desc"
    },
    skip: page * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      createdAt: true,
      level: true,
      entity: true,
      entityId: true,
      message: true,
      code: true
    }
  }), prisma.syncLog.count({
    where
  })]);
  const deadLetterJobs = await prisma.syncJob.findMany({
    where: {
      shopId,
      status: "dead_letter"
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 20,
    select: {
      id: true,
      entityType: true,
      entityId: true,
      createdAt: true,
      error: true,
      attempts: true
    }
  });
  return {
    logs,
    total,
    page,
    entity,
    level,
    time,
    deadLetterJobs,
    locale
  };
};
const action = async ({
  request
}) => {
  const {
    session
  } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const jobId = String(form.get("jobId") ?? "");
  if (intent === "retry" && jobId) {
    const job = await prisma.syncJob.findFirst({
      where: {
        id: jobId,
        shopId
      }
    });
    if (!job) return {
      ok: false,
      message: "Job not found."
    };
    await prisma.syncJob.update({
      where: {
        id: jobId
      },
      data: {
        status: "pending",
        attempts: 0,
        error: null
      }
    });
    await enqueueSyncJob({
      shopId,
      entityType: job.entityType,
      entityId: job.entityId,
      direction: job.direction,
      source: "manual",
      payload: job.payload && typeof job.payload === "object" ? job.payload : {},
      operation: "retry",
      idempotencyKey: `retry:${jobId}:${Date.now()}`
    });
    return {
      ok: true,
      message: `Job ${jobId} re-queued.`
    };
  }
  if (intent === "retry_all") {
    const jobs = await prisma.syncJob.findMany({
      where: {
        shopId,
        status: "dead_letter"
      },
      take: 100
    });
    await prisma.syncJob.updateMany({
      where: {
        shopId,
        status: "dead_letter"
      },
      data: {
        status: "pending",
        attempts: 0
      }
    });
    const stamp = Date.now();
    for (const job of jobs) {
      await enqueueSyncJob({
        shopId,
        entityType: job.entityType,
        entityId: job.entityId,
        direction: job.direction,
        source: "manual",
        payload: job.payload && typeof job.payload === "object" ? job.payload : {},
        operation: "retry",
        idempotencyKey: `retry_all:${job.id}:${stamp}`
      });
    }
    return {
      ok: true,
      message: `${jobs.length} dead-letter jobs re-queued.`
    };
  }
  return {
    ok: false,
    message: "Unknown intent."
  };
};
const app_logs = UNSAFE_withComponentProps(function LogsPage() {
  const {
    logs,
    total,
    page,
    entity,
    level,
    time,
    deadLetterJobs,
    locale
  } = useLoaderData();
  const actionData = useActionData();
  const totalPages = Math.ceil(total / PAGE_SIZE);
  return /* @__PURE__ */ jsxs("s-page", {
    heading: t("logs.title", locale),
    children: [/* @__PURE__ */ jsx("s-button", {
      slot: "secondary-actions",
      variant: "secondary",
      href: "/app/reports",
      children: "Export CSV"
    }), /* @__PURE__ */ jsx("s-button", {
      slot: "secondary-actions",
      variant: "secondary",
      href: "/app/conflicts",
      children: "Conflicts"
    }), actionData?.ok === true ? /* @__PURE__ */ jsx("s-banner", {
      tone: "success",
      children: actionData.message
    }) : null, deadLetterJobs.length > 0 ? /* @__PURE__ */ jsxs("s-section", {
      heading: `Dead-letter jobs (${deadLetterJobs.length})`,
      subheading: "These jobs exhausted all retries. Review and re-queue.",
      children: [/* @__PURE__ */ jsxs(Form, {
        method: "post",
        style: {
          display: "inline"
        },
        children: [/* @__PURE__ */ jsx("input", {
          type: "hidden",
          name: "intent",
          value: "retry_all"
        }), /* @__PURE__ */ jsx("s-button", {
          type: "submit",
          variant: "secondary",
          children: t("logs.requeueAll", locale)
        })]
      }), /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Created"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Attempts"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Action"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: deadLetterJobs.map((j) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              children: j.entityType
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: j.entityId
            }), /* @__PURE__ */ jsx("s-table-cell", {
              suppressHydrationWarning: true,
              children: new Date(j.createdAt).toLocaleString()
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: String(j.attempts)
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsxs(Form, {
                method: "post",
                style: {
                  display: "inline"
                },
                children: [/* @__PURE__ */ jsx("input", {
                  type: "hidden",
                  name: "intent",
                  value: "retry"
                }), /* @__PURE__ */ jsx("input", {
                  type: "hidden",
                  name: "jobId",
                  value: j.id
                }), /* @__PURE__ */ jsx("s-button", {
                  type: "submit",
                  variant: "secondary",
                  children: "Retry"
                })]
              })
            })]
          }, j.id))
        })]
      })]
    }) : null, /* @__PURE__ */ jsx("s-section", {
      heading: t("logs.filter", locale),
      children: /* @__PURE__ */ jsx(Form, {
        method: "get",
        children: /* @__PURE__ */ jsxs("s-stack", {
          direction: "inline",
          gap: "base",
          children: [/* @__PURE__ */ jsxs("s-select", {
            label: t("common.entity", locale),
            name: "entity",
            value: entity,
            children: [/* @__PURE__ */ jsx("s-option", {
              value: "",
              children: "All entities"
            }), ["product", "inventory", "order", "customer", "fulfillment", "refund", "payout", "metafield", "crm"].map((e) => /* @__PURE__ */ jsx("s-option", {
              value: e,
              children: e.charAt(0).toUpperCase() + e.slice(1)
            }, e))]
          }), /* @__PURE__ */ jsxs("s-select", {
            label: t("common.level", locale),
            name: "level",
            value: level,
            children: [/* @__PURE__ */ jsx("s-option", {
              value: "",
              children: "All levels"
            }), /* @__PURE__ */ jsx("s-option", {
              value: "error",
              children: "Error"
            }), /* @__PURE__ */ jsx("s-option", {
              value: "warn",
              children: "Warning"
            }), /* @__PURE__ */ jsx("s-option", {
              value: "info",
              children: "Info"
            })]
          }), /* @__PURE__ */ jsxs("s-select", {
            label: "Time range",
            name: "time",
            value: time,
            children: [/* @__PURE__ */ jsx("s-option", {
              value: "",
              children: "All time"
            }), /* @__PURE__ */ jsx("s-option", {
              value: "1h",
              children: "Last 1h"
            }), /* @__PURE__ */ jsx("s-option", {
              value: "24h",
              children: "Last 24h"
            }), /* @__PURE__ */ jsx("s-option", {
              value: "7d",
              children: "Last 7d"
            })]
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: t("common.filter", locale)
          })]
        })
      })
    }), /* @__PURE__ */ jsxs("s-section", {
      heading: `Logs (${total} total, page ${page + 1}/${Math.max(1, totalPages)})`,
      children: [logs.length === 0 ? /* @__PURE__ */ jsxs("s-empty-state", {
        heading: "No logs found",
        children: [/* @__PURE__ */ jsx("s-text", {
          slot: "subheading",
          children: "No logs match the selected filters."
        }), /* @__PURE__ */ jsx("s-button", {
          slot: "primary-action",
          variant: "primary",
          href: "/app/logs",
          children: "Clear filters"
        })]
      }) : /* @__PURE__ */ jsxs("s-table", {
        children: [/* @__PURE__ */ jsxs("s-table-header-row", {
          children: [/* @__PURE__ */ jsx("s-table-header", {
            listSlot: "primary",
            children: "Time"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Level"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Entity"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Entity ID"
          }), /* @__PURE__ */ jsx("s-table-header", {
            children: "Message"
          })]
        }), /* @__PURE__ */ jsx("s-table-body", {
          children: logs.map((l) => /* @__PURE__ */ jsxs("s-table-row", {
            children: [/* @__PURE__ */ jsx("s-table-cell", {
              suppressHydrationWarning: true,
              children: new Date(l.createdAt).toLocaleString()
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: /* @__PURE__ */ jsx("s-badge", {
                tone: l.level === "error" ? "critical" : l.level === "warn" ? "warning" : "neutral",
                children: l.level
              })
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: l.entity ?? ""
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: l.entityId ?? ""
            }), /* @__PURE__ */ jsx("s-table-cell", {
              children: l.message
            })]
          }, l.id))
        })]
      }), /* @__PURE__ */ jsxs("s-stack", {
        direction: "inline",
        gap: "base",
        children: [page > 0 ? /* @__PURE__ */ jsxs(Form, {
          method: "get",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "entity",
            value: entity
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "level",
            value: level
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "time",
            value: time
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "page",
            value: String(page - 1)
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "← Previous"
          })]
        }) : null, page + 1 < totalPages ? /* @__PURE__ */ jsxs(Form, {
          method: "get",
          children: [/* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "entity",
            value: entity
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "level",
            value: level
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "time",
            value: time
          }), /* @__PURE__ */ jsx("input", {
            type: "hidden",
            name: "page",
            value: String(page + 1)
          }), /* @__PURE__ */ jsx("s-button", {
            type: "submit",
            variant: "secondary",
            children: "Next →"
          })]
        }) : null]
      })]
    })]
  });
});
const ErrorBoundary13 = UNSAFE_withErrorBoundaryProps(function ErrorBoundary14() {
  return boundary.error(useRouteError());
});
const headers = (headersArgs) => boundary.headers(headersArgs);
const route26 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary: ErrorBoundary13,
  action,
  default: app_logs,
  headers,
  loader
}, Symbol.toStringTag, { value: "Module" }));
const serverManifest = { "entry": { "module": "/assets/entry.client-CgUc4M6H.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js"], "css": [] }, "routes": { "root": { "id": "root", "parentId": void 0, "path": "", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": false, "module": "/assets/root-BdCrMRaq.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/webhooks.app.scopes_update": { "id": "routes/webhooks.app.scopes_update", "parentId": "root", "path": "webhooks/app/scopes_update", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/webhooks.app.scopes_update-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/webhooks.app.uninstalled": { "id": "routes/webhooks.app.uninstalled", "parentId": "root", "path": "webhooks/app/uninstalled", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/webhooks.app.uninstalled-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/webhooks.compliance": { "id": "routes/webhooks.compliance", "parentId": "root", "path": "webhooks/compliance", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/webhooks.compliance-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/api.v1.sync-jobs": { "id": "routes/api.v1.sync-jobs", "parentId": "root", "path": "api/v1/sync-jobs", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/api.v1.sync-jobs-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/api.v1.webhooks": { "id": "routes/api.v1.webhooks", "parentId": "root", "path": "api/v1/webhooks", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/api.v1.webhooks-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/webhooks.bridge": { "id": "routes/webhooks.bridge", "parentId": "root", "path": "webhooks/bridge", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/webhooks.bridge-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/api.v1.health": { "id": "routes/api.v1.health", "parentId": "root", "path": "api/v1/health", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/api.v1.health-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/api.v1.status": { "id": "routes/api.v1.status", "parentId": "root", "path": "api/v1/status", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/api.v1.status-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/webhooks.sync": { "id": "routes/webhooks.sync", "parentId": "root", "path": "webhooks/sync", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/webhooks.sync-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/_index": { "id": "routes/_index", "parentId": "root", "path": void 0, "index": true, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/route-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/auth.$": { "id": "routes/auth.$", "parentId": "root", "path": "auth/*", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/auth._-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app": { "id": "routes/app", "parentId": "root", "path": "app", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app-C8GFdc_V.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.reports[.]csv": { "id": "routes/app.reports[.]csv", "parentId": "routes/app", "path": "reports.csv", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": false, "hasErrorBoundary": false, "module": "/assets/app.reports_._csv-l0sNRNKZ.js", "imports": [], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.connection": { "id": "routes/app.connection", "parentId": "routes/app", "path": "connection", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.connection-DvT3WW3j.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.conflicts": { "id": "routes/app.conflicts", "parentId": "routes/app", "path": "conflicts", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.conflicts-CT_np45a.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.mappings": { "id": "routes/app.mappings", "parentId": "routes/app", "path": "mappings", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.mappings-BACVNN82.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.matching": { "id": "routes/app.matching", "parentId": "routes/app", "path": "matching", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.matching-IPxfl9T_.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.settings": { "id": "routes/app.settings", "parentId": "routes/app", "path": "settings", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.settings-CeH-Hvew.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.imports": { "id": "routes/app.imports", "parentId": "routes/app", "path": "imports", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.imports-JVhzTnNQ.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.records": { "id": "routes/app.records", "parentId": "routes/app", "path": "records", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.records-DOMdPeT1.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.reports": { "id": "routes/app.reports", "parentId": "routes/app", "path": "reports", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": false, "module": "/assets/app.reports-ddkYzNb3.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app._index": { "id": "routes/app._index", "parentId": "routes/app", "path": void 0, "index": true, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app._index-CykFfmYD.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.status": { "id": "routes/app.status", "parentId": "routes/app", "path": "status", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.status-byY-brUO.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.audit": { "id": "routes/app.audit", "parentId": "routes/app", "path": "audit", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.audit-BHl_u2AA.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.rules": { "id": "routes/app.rules", "parentId": "routes/app", "path": "rules", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.rules-DZh_EhBn.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 }, "routes/app.logs": { "id": "routes/app.logs", "parentId": "routes/app", "path": "logs", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasClientMiddleware": false, "hasDefaultExport": true, "hasErrorBoundary": true, "module": "/assets/app.logs-DfhCfpbH.js", "imports": ["/assets/jsx-runtime-DdMCeP_1.js", "/assets/index-B_XDHl4h.js", "/assets/i18n-BMTusz6t.js"], "css": [], "clientActionModule": void 0, "clientLoaderModule": void 0, "clientMiddlewareModule": void 0, "hydrateFallbackModule": void 0 } }, "url": "/assets/manifest-12fd289f.js", "version": "12fd289f", "sri": void 0 };
const assetsBuildDirectory = "build/client";
const basename = "/";
const future = { "unstable_optimizeDeps": false, "v8_passThroughRequests": false, "v8_trailingSlashAwareDataRequests": false, "unstable_previewServerPrerendering": false, "v8_middleware": false, "v8_splitRouteModules": false, "v8_viteEnvironmentApi": false };
const ssr = true;
const isSpaMode = false;
const prerender = [];
const routeDiscovery = { "mode": "lazy", "manifestPath": "/__manifest" };
const publicPath = "/";
const entry = { module: entryServer };
const routes = {
  "root": {
    id: "root",
    parentId: void 0,
    path: "",
    index: void 0,
    caseSensitive: void 0,
    module: route0
  },
  "routes/webhooks.app.scopes_update": {
    id: "routes/webhooks.app.scopes_update",
    parentId: "root",
    path: "webhooks/app/scopes_update",
    index: void 0,
    caseSensitive: void 0,
    module: route1
  },
  "routes/webhooks.app.uninstalled": {
    id: "routes/webhooks.app.uninstalled",
    parentId: "root",
    path: "webhooks/app/uninstalled",
    index: void 0,
    caseSensitive: void 0,
    module: route2
  },
  "routes/webhooks.compliance": {
    id: "routes/webhooks.compliance",
    parentId: "root",
    path: "webhooks/compliance",
    index: void 0,
    caseSensitive: void 0,
    module: route3
  },
  "routes/api.v1.sync-jobs": {
    id: "routes/api.v1.sync-jobs",
    parentId: "root",
    path: "api/v1/sync-jobs",
    index: void 0,
    caseSensitive: void 0,
    module: route4
  },
  "routes/api.v1.webhooks": {
    id: "routes/api.v1.webhooks",
    parentId: "root",
    path: "api/v1/webhooks",
    index: void 0,
    caseSensitive: void 0,
    module: route5
  },
  "routes/webhooks.bridge": {
    id: "routes/webhooks.bridge",
    parentId: "root",
    path: "webhooks/bridge",
    index: void 0,
    caseSensitive: void 0,
    module: route6
  },
  "routes/api.v1.health": {
    id: "routes/api.v1.health",
    parentId: "root",
    path: "api/v1/health",
    index: void 0,
    caseSensitive: void 0,
    module: route7
  },
  "routes/api.v1.status": {
    id: "routes/api.v1.status",
    parentId: "root",
    path: "api/v1/status",
    index: void 0,
    caseSensitive: void 0,
    module: route8
  },
  "routes/webhooks.sync": {
    id: "routes/webhooks.sync",
    parentId: "root",
    path: "webhooks/sync",
    index: void 0,
    caseSensitive: void 0,
    module: route9
  },
  "routes/_index": {
    id: "routes/_index",
    parentId: "root",
    path: void 0,
    index: true,
    caseSensitive: void 0,
    module: route10
  },
  "routes/auth.$": {
    id: "routes/auth.$",
    parentId: "root",
    path: "auth/*",
    index: void 0,
    caseSensitive: void 0,
    module: route11
  },
  "routes/app": {
    id: "routes/app",
    parentId: "root",
    path: "app",
    index: void 0,
    caseSensitive: void 0,
    module: route12
  },
  "routes/app.reports[.]csv": {
    id: "routes/app.reports[.]csv",
    parentId: "routes/app",
    path: "reports.csv",
    index: void 0,
    caseSensitive: void 0,
    module: route13
  },
  "routes/app.connection": {
    id: "routes/app.connection",
    parentId: "routes/app",
    path: "connection",
    index: void 0,
    caseSensitive: void 0,
    module: route14
  },
  "routes/app.conflicts": {
    id: "routes/app.conflicts",
    parentId: "routes/app",
    path: "conflicts",
    index: void 0,
    caseSensitive: void 0,
    module: route15
  },
  "routes/app.mappings": {
    id: "routes/app.mappings",
    parentId: "routes/app",
    path: "mappings",
    index: void 0,
    caseSensitive: void 0,
    module: route16
  },
  "routes/app.matching": {
    id: "routes/app.matching",
    parentId: "routes/app",
    path: "matching",
    index: void 0,
    caseSensitive: void 0,
    module: route17
  },
  "routes/app.settings": {
    id: "routes/app.settings",
    parentId: "routes/app",
    path: "settings",
    index: void 0,
    caseSensitive: void 0,
    module: route18
  },
  "routes/app.imports": {
    id: "routes/app.imports",
    parentId: "routes/app",
    path: "imports",
    index: void 0,
    caseSensitive: void 0,
    module: route19
  },
  "routes/app.records": {
    id: "routes/app.records",
    parentId: "routes/app",
    path: "records",
    index: void 0,
    caseSensitive: void 0,
    module: route20
  },
  "routes/app.reports": {
    id: "routes/app.reports",
    parentId: "routes/app",
    path: "reports",
    index: void 0,
    caseSensitive: void 0,
    module: route21
  },
  "routes/app._index": {
    id: "routes/app._index",
    parentId: "routes/app",
    path: void 0,
    index: true,
    caseSensitive: void 0,
    module: route22
  },
  "routes/app.status": {
    id: "routes/app.status",
    parentId: "routes/app",
    path: "status",
    index: void 0,
    caseSensitive: void 0,
    module: route23
  },
  "routes/app.audit": {
    id: "routes/app.audit",
    parentId: "routes/app",
    path: "audit",
    index: void 0,
    caseSensitive: void 0,
    module: route24
  },
  "routes/app.rules": {
    id: "routes/app.rules",
    parentId: "routes/app",
    path: "rules",
    index: void 0,
    caseSensitive: void 0,
    module: route25
  },
  "routes/app.logs": {
    id: "routes/app.logs",
    parentId: "routes/app",
    path: "logs",
    index: void 0,
    caseSensitive: void 0,
    module: route26
  }
};
const allowedActionOrigins = false;
export {
  allowedActionOrigins,
  serverManifest as assets,
  assetsBuildDirectory,
  basename,
  entry,
  future,
  isSpaMode,
  prerender,
  publicPath,
  routeDiscovery,
  routes,
  ssr
};
