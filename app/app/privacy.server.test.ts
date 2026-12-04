import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { dbPrivacyHooks, redactShop, requireShop } from "./privacy.server";

const shopId = "shop-a.myshopify.com";

function mockDb() {
  const calls: Record<string, Array<{ op: string; args: unknown }>> = {};
  const model = (name: string) => ({
    deleteMany: vi.fn(async (args: unknown) => { (calls[name] ??= []).push({ op: "deleteMany", args }); return { count: 0 }; }),
    updateMany: vi.fn(async (args: unknown) => { (calls[name] ??= []).push({ op: "updateMany", args }); return { count: 0 }; }),
    create: vi.fn(async (args: unknown) => { (calls[name] ??= []).push({ op: "create", args }); return { id: "x" }; }),
    findMany: vi.fn(async () => []),
    delete: vi.fn(async () => ({})),
  });
  const names = [
    "entityLink", "syncJob", "syncLog", "webhookEvent", "syncSetting", "taxMapping", "paymentMapping", "shippingMapping",
    "locationMapping", "journalMapping", "pricelistMapping", "ruleSet", "matchCandidate", "conflictRecord", "auditRun",
    "importRun", "alert", "apiKey", "privacyRequest", "odooConnection", "session", "workerHeartbeat", "shop",
  ];
  const db: Record<string, ReturnType<typeof model>> = {};
  for (const n of names) db[n] = model(n);
  return { db: db as unknown as PrismaClient & Record<string, ReturnType<typeof model>>, calls };
}

import type { PrivacyWebhookContext } from "@shopify-odoo/sync";
const ctx = (topic: string, rawBody = "{}"): PrivacyWebhookContext => ({ shopId, topic: topic as PrivacyWebhookContext["topic"], rawBody, receivedAt: new Date().toISOString() });

describe("customers/data_request", () => {
  it("records request, no PII payload stored", async () => {
    const { db, calls } = mockDb();
    await dbPrivacyHooks(db).onCustomerDataRequest(ctx("customers/data_request", JSON.stringify({ customer: { id: 1, email: "a@b.c" } })), "1");
    expect(calls["privacyRequest"]?.some((c) => c.op === "create")).toBe(true);
    const created = calls["privacyRequest"]?.find((c) => c.op === "create")?.args as { data: Record<string, unknown> };
    expect(JSON.stringify(created.data)).not.toContain("a@b.c"); // PII not persisted
  });
});

describe("customers/redact", () => {
  it("deletes customer entity links + customer jobs/logs; scrubs raw webhook bodies; marks completed; never throws", async () => {
    const { db, calls } = mockDb();
    await dbPrivacyHooks(db).onCustomerRedact(ctx("customers/redact", JSON.stringify({ customer: { id: 123 } })), "123");

    expect(calls["entityLink"]?.some((c) => c.op === "deleteMany" && JSON.stringify(c.args).includes("customer"))).toBe(true);
    expect(calls["syncJob"]?.some((c) => c.op === "deleteMany")).toBe(true);
    expect(calls["syncLog"]?.some((c) => c.op === "deleteMany")).toBe(true);
    expect(calls["privacyRequest"]?.some((c) => c.op === "updateMany" && JSON.stringify(c.args).includes("completed"))).toBe(true);

    // every delete scoped by shopId
    for (const name of ["entityLink", "syncJob", "syncLog", "webhookEvent"]) {
      for (const c of calls[name] ?? []) expect(JSON.stringify(c.args)).toContain(shopId);
    }
  });

  it("idempotent: already-redacted customer does not throw", async () => {
    const { db } = mockDb();
    await dbPrivacyHooks(db).onCustomerRedact(ctx("customers/redact"), null); // no id
    await dbPrivacyHooks(db).onCustomerRedact(ctx("customers/redact"), null);
  });
});

describe("shop/redact", () => {
  it("deletes ALL shop data across every table + encrypted credentials + sessions", async () => {
    const { db, calls } = mockDb();
    await dbPrivacyHooks(db).onShopRedact(ctx("shop/redact"));
    for (const t of ["syncLog", "syncJob", "entityLink", "webhookEvent", "odooConnection", "apiKey", "alert", "importRun", "privacyRequest", "session", "shop"]) {
      expect(calls[t]?.some((c) => c.op === "deleteMany"), `${t} not cleared`).toBe(true);
    }
    expect(calls["odooConnection"]?.some((c) => c.op === "deleteMany" && JSON.stringify(c.args).includes(shopId))).toBe(true);
  });

  it("redactShop scopes every delete by shopId", async () => {
    const { db, calls } = mockDb();
    await redactShop(db, shopId);
    const all = Object.values(calls).flat();
    expect(all.length).toBeGreaterThan(10);
    for (const c of all) expect(JSON.stringify(c.args)).toContain(shopId);
  });
});

describe("app/uninstalled", () => {
  it("deletes encrypted credentials + sessions + marks uninstalled", async () => {
    const { db, calls } = mockDb();
    await dbPrivacyHooks(db).onAppUninstalled(ctx("app/uninstalled"));
    expect(calls["odooConnection"]?.some((c) => c.op === "deleteMany")).toBe(true); // credential deletion
    expect(calls["session"]?.some((c) => c.op === "deleteMany")).toBe(true);
    expect(calls["shop"]?.some((c) => c.op === "updateMany" && JSON.stringify(c.args).includes("uninstalledAt"))).toBe(true);
    expect(calls["shop"]?.some((c) => c.op === "updateMany" && JSON.stringify(c.args).includes("accessTokenEnc"))).toBe(true);
  });
});

describe("requireShop", () => {
  it("rejects empty", () => { expect(() => requireShop("")).toThrow(); expect(requireShop(" s ")).toBe("s"); });
});
