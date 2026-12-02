import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonRpcTransport, Json2Transport, connect } from "@shopify-odoo/odoo-client";
import { MockOdoo } from "./mock-odoo.js";

describe("Odoo searchRead against mock transports", () => {
  let mock: MockOdoo;
  let baseUrl: string;

  afterEach(async () => {
    if (mock) await mock.stop();
  });

  describe.each([
    { version: "16.0", versionInfo: [16, 0, 0, "final", 0], label: "Odoo 16 (JSON-RPC)" },
    { version: "17.0", versionInfo: [17, 0, 0, "final", 0], label: "Odoo 17 (JSON-RPC)" },
    { version: "18.0", versionInfo: [18, 0, 0, "final", 0], label: "Odoo 18 (JSON-RPC)" },
  ])("$label", ({ version, versionInfo }) => {
    beforeEach(async () => {
      mock = new MockOdoo({ version, versionInfo, apiKey: "k", db: "d" });
      baseUrl = await mock.start();
    });

    it("answers a scripted searchRead and reports version", async () => {
      const t = new JsonRpcTransport({ url: baseUrl, db: "d", username: "u", apiKey: "k" });
      const v = await t.serverVersion();
      expect(v.major).toBe(Number(version.split(".")[0]));
      const rows = await t.searchRead("res.partner", { fields: ["name"], limit: 10 });
      expect(rows.length).toBeGreaterThanOrEqual(1);
      expect(rows[0]).toHaveProperty("name");
    });
  });

  describe("Odoo 19 (JSON-2)", () => {
    beforeEach(async () => {
      mock = new MockOdoo({ version: "19.0", versionInfo: [19, 0, 0, "final", 0, ""], apiKey: "k", db: "d" });
      baseUrl = await mock.start();
    });

    it("answers a scripted searchRead over /json/2 with bearer auth", async () => {
      const t = new Json2Transport({ url: baseUrl, db: "d", username: "u", apiKey: "k" });
      const v = await t.serverVersion();
      expect(v.major).toBe(19);
      const rows = await t.searchRead("res.partner", { fields: ["name"], limit: 10 });
      expect(rows.length).toBeGreaterThanOrEqual(1);
      const call = mock.requests.find((r) => r.url.startsWith("/json/2/res.partner/search_read"));
      expect(call).toBeTruthy();
      expect((call?.headers as Record<string, string>)["authorization"]).toBe("bearer k");
    });

    it("rejects a bad API key with E_ODOO_AUTH", async () => {
      const t = new Json2Transport({ url: baseUrl, db: "d", username: "u", apiKey: "WRONG" });
      await expect(t.searchRead("res.partner", {})).rejects.toMatchObject({ code: "E_ODOO_AUTH" });
    });
  });

  it("connect() picks JSON-2 on Odoo 19 and JSON-RPC on 16", async () => {
    mock = new MockOdoo({ version: "19.0", versionInfo: [19, 0, 0, "final", 0, ""], apiKey: "k", db: "d" });
    baseUrl = await mock.start();
    const c19 = await connect({ url: baseUrl, db: "d", username: "u", apiKey: "k" });
    expect(c19.capabilities.adapter).toBe("json2");
    expect(c19.capabilities.major).toBe(19);
    await mock.stop();

    mock = new MockOdoo({ version: "16.0", versionInfo: [16, 0, 0, "final", 0], apiKey: "k", db: "d" });
    baseUrl = await mock.start();
    const c16 = await connect({ url: baseUrl, db: "d", username: "u", apiKey: "k" });
    expect(c16.capabilities.adapter).toBe("jsonrpc");
    expect(c16.capabilities.major).toBe(16);
  });
});
