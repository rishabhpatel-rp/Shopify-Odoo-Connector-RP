/**
 * scripts/odoo-demo-live.ts
 *
 * Uses demo.odoo.com/start to provision a free temporary Odoo demo database,
 * then runs live integration tests directly (XML-RPC with X-Odoo-Database header).
 *
 * SOLVES B-DOCKER (§22.2): no Docker needed. demo.odoo.com gives a real Odoo instance.
 * Run: npx tsx scripts/odoo-demo-live.ts
 *
 * Note: demo.odoo.com provisions Odoo 20 Community/Enterprise as of Dec 2026.
 * The host is multi-tenant, so ALL requests need X-Odoo-Database header.
 * Credentials cached in git-ignored .env.odoo.demo for session reuse.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { buildMethodCall, parseXmlRpcResponse } from "../packages/odoo-client/src/xmlrpc-codec.js";

// ── Types ─────────────────────────────────────────────────────────────────────

interface DemoCredentials {
  host: string;
  database: string;
  user: string;
  password: string;
}

// ── Low-level XML-RPC call (with database routing header) ─────────────────────

async function xmlRpcCall(
  url: string,
  method: string,
  params: unknown[],
  database?: string,
): Promise<unknown> {
  const headers: Record<string, string> = {
    "Content-Type": "text/xml",
    "User-Agent": "shopify-odoo-connector/demo",
  };
  if (database) headers["X-Odoo-Database"] = database;

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: buildMethodCall(method, params),
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  return parseXmlRpcResponse(body);
}

// ── Provision demo DB from demo.odoo.com ──────────────────────────────────────

async function getDemoCredentials(demoFile: string): Promise<DemoCredentials> {
  if (fs.existsSync(demoFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(demoFile, "utf8")) as DemoCredentials;
      if (cached.host && cached.database && cached.user && cached.password) {
        console.log("ℹ️  Reusing cached demo credentials from", demoFile);
        return cached;
      }
    } catch { /* fall through */ }
  }

  console.log("🌐 Provisioning Odoo demo database from demo.odoo.com …");
  console.log("   (Takes 10–60 s on first run)");

  // demo.odoo.com/start is a multi-database host; no X-Odoo-Database needed for the start call
  const result = await xmlRpcCall("https://demo.odoo.com/start", "start", []);
  if (!result || typeof result !== "object") {
    throw new Error(
      `Unexpected response from demo.odoo.com: ${JSON.stringify(result)}\n` +
      "Service may be temporarily unavailable — try again in a few minutes."
    );
  }

  const r = result as Record<string, unknown>;
  if (!r["host"] || !r["database"]) {
    throw new Error(
      `Missing host/database: ${JSON.stringify(r)}\n` +
      "demo.odoo.com may be rate-limiting. Try again in a few minutes."
    );
  }

  const creds: DemoCredentials = {
    host: String(r["host"]).replace(/\/+$/, ""),
    database: String(r["database"]),
    user: String(r["user"] ?? "admin"),
    password: String(r["password"] ?? "admin"),
  };

  fs.writeFileSync(demoFile, JSON.stringify(creds, null, 2), "utf8");
  console.log("✅ Demo DB provisioned. Cached to", demoFile);
  return creds;
}

// ── Run live tests ────────────────────────────────────────────────────────────

async function runLiveTests(creds: DemoCredentials): Promise<void> {
  const { host, database, user, password } = creds;
  const commonUrl = `${host}/xmlrpc/2/common`;
  const objectUrl = `${host}/xmlrpc/2/object`;

  console.log("\n──────────────────────────────────────────────────────");
  console.log(" 🔗 Live Odoo Integration Test (demo.odoo.com)");
  console.log("──────────────────────────────────────────────────────");
  console.log(`  Host     : ${host}`);
  console.log(`  Database : ${database}`);
  console.log(`  User     : ${user}`);
  console.log("──────────────────────────────────────────────────────");

  // 1. Version (using /web/version which works on all Odoo versions)
  console.log("\n[1/6] Odoo version …");
  const versionRes = await fetch(`${host}/web/version`, {
    headers: { "Content-Type": "application/json", "X-Odoo-Database": database },
  });
  const versionJson = await versionRes.json() as Record<string, unknown>;
  const serverVersion = String(versionJson["version"] ?? "unknown");
  console.log(`  ✅ Odoo ${serverVersion}`);

  // 2. Authenticate via XML-RPC (password works as credential on demo instances)
  console.log("\n[2/6] Authenticating via XML-RPC …");
  const uid = await xmlRpcCall(
    commonUrl,
    "authenticate",
    [database, user, password, {}],
    database,
  );
  if (!uid || typeof uid !== "number") {
    throw new Error("Authentication failed — uid = " + String(uid));
  }
  console.log(`  ✅ uid = ${uid}`);

  // 3. Products
  console.log("\n[3/6] product.template (first 5) …");
  const products = await xmlRpcCall(
    objectUrl,
    "execute_kw",
    [database, uid, password, "product.template", "search_read",
      [[]], { fields: ["id", "name", "list_price", "type", "default_code", "active"], limit: 5 }],
    database,
  ) as unknown[];
  console.log(`  ✅ ${products.length} products`);
  // Debug first record to verify struct shape
  if (products.length > 0) {
    const first = products[0] as Record<string, unknown>;
    const keys = Object.keys(first);
    if (keys.length === 0) {
      console.log(`     (first record keys: ${JSON.stringify(products[0]).slice(0, 120)})`);
    }
    for (const p of products.slice(0, 5)) {
      const pr = p as Record<string, unknown>;
      console.log(`     id=${String(pr["id"] ?? "?")}  "${String(pr["name"] ?? "?")}"  price=${String(pr["list_price"] ?? "?")}`);
    }
  }

  // 4. Customers
  console.log("\n[4/6] res.partner customers (first 5) …");
  const customers = await xmlRpcCall(
    objectUrl,
    "execute_kw",
    [database, uid, password, "res.partner", "search_read",
      [[["customer_rank", ">", 0]]], { fields: ["id", "name", "email", "phone"], limit: 5 }],
    database,
  ) as unknown[];
  console.log(`  ✅ ${customers.length} customers`);
  for (const c of customers) {
    const cr = c as Record<string, unknown>;
    console.log(`     id=${cr["id"]}  "${String(cr["name"])}"  ${String(cr["email"] ?? "—")}`);
  }

  // 5. Inventory
  console.log("\n[5/6] stock.quant (first 5) …");
  const quants = await xmlRpcCall(
    objectUrl,
    "execute_kw",
    [database, uid, password, "stock.quant", "search_read",
      [[]], { fields: ["id", "product_id", "quantity", "available_quantity", "location_id"], limit: 5 }],
    database,
  ) as unknown[];
  console.log(`  ✅ ${quants.length} quants`);

  // 6. Sale orders
  console.log("\n[6/6] sale.order (first 3) …");
  const orders = await xmlRpcCall(
    objectUrl,
    "execute_kw",
    [database, uid, password, "sale.order", "search_read",
      [[]], { fields: ["id", "name", "amount_total", "state", "partner_id"], limit: 3 }],
    database,
  ) as unknown[];
  console.log(`  ✅ ${orders.length} sale orders`);
  for (const o of orders) {
    const or = o as Record<string, unknown>;
    console.log(`     id=${or["id"]}  "${String(or["name"])}"  total=${String(or["amount_total"])}  ${String(or["state"])}`);
  }

  console.log("\n──────────────────────────────────────────────────────");
  console.log(" ✅  ALL LIVE ODOO TESTS PASSED");
  console.log("──────────────────────────────────────────────────────");
  console.log("\n📋 Add to .env to connect the app to this demo Odoo:");
  console.log(`   ODOO_URL=${host}`);
  console.log(`   ODOO_DB=${database}`);
  console.log(`   ODOO_USER=${user}`);
  console.log(`   ODOO_API_KEY=${password}   # demo password = XML-RPC credential`);
  console.log("\n⚠️  Expires after a few hours of inactivity. Delete .env.odoo.demo to reprovision.");
}

// ── Main ──────────────────────────────────────────────────────────────────────

const DEMO_CACHE = path.join(process.cwd(), ".env.odoo.demo");

try {
  const creds = await getDemoCredentials(DEMO_CACHE);
  await runLiveTests(creds);
} catch (err) {
  console.error("\n❌ Failed:", err instanceof Error ? err.message : String(err));
  if (fs.existsSync(DEMO_CACHE)) {
    console.log("   Deleted stale cache. Run again to provision fresh.");
    fs.unlinkSync(DEMO_CACHE);
  }
  process.exit(1);
}
