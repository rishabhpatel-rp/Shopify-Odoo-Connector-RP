import { connect, type OdooTransport } from "@shopify-odoo/odoo-client";

/** Idempotent Odoo Chart-of-Accounts + bank journal bootstrap for connector order/invoice/payment flow. */
const url = process.env.ODOO_URL ?? "http://127.0.0.1:8016";
const db = process.env.ODOO_DB ?? "odoo16";
const username = process.env.ODOO_USERNAME ?? "connector_api";
const apiKey = process.env.ODOO_API_KEY ?? process.env.ODOO16_ODOO_API_KEY ?? "";

async function ensureAccount(t: OdooTransport, companyId: number, code: string, name: string, type: string): Promise<number> {
  const found = await t.searchRead("account.account", { domain: [["code", "=", code], ["company_id", "=", companyId]], fields: ["id"], limit: 1 });
  if (found[0] && typeof found[0]["id"] === "number") return found[0]["id"] as number;
  return t.create("account.account", { name, code, account_type: type, company_id: companyId });
}

async function ensureJournal(t: OdooTransport, companyId: number, code: string, name: string, type: string, defaultAccountId?: number): Promise<number> {
  const found = await t.searchRead("account.journal", { domain: [["code", "=", code], ["company_id", "=", companyId]], fields: ["id"], limit: 1 });
  if (found[0] && typeof found[0]["id"] === "number") {
    if (defaultAccountId) await t.write("account.journal", [found[0]["id"] as number], { default_account_id: defaultAccountId });
    return found[0]["id"] as number;
  }
  const id = await t.create("account.journal", {
    name, code, type, company_id: companyId,
    invoice_reference_type: "none", invoice_reference_model: "odoo",
    ...(defaultAccountId ? { default_account_id: defaultAccountId } : {}),
  });
  return id;
}

async function main(): Promise<void> {
  const { transport } = await connect({ url, db, username, apiKey });
  const company = (await transport.searchRead("res.company", { fields: ["id", "name"], limit: 1 }))[0];
  const companyId = (company?.["id"] as number) ?? 1;

  const accounts = {
    bank: await ensureAccount(transport, companyId, "1000", "Bank", "asset_cash"),
    receivable: await ensureAccount(transport, companyId, "1100", "Accounts Receivable", "asset_receivable"),
    payable: await ensureAccount(transport, companyId, "2000", "Accounts Payable", "liability_payable"),
    taxPayable: await ensureAccount(transport, companyId, "2100", "Tax Payable", "liability_current"),
    equity: await ensureAccount(transport, companyId, "3000", "Equity", "equity"),
    revenue: await ensureAccount(transport, companyId, "4000", "Revenue", "income"),
    expense: await ensureAccount(transport, companyId, "5000", "Expenses", "expense"),
    costOfRevenue: await ensureAccount(transport, companyId, "5100", "Cost of Revenue", "expense_direct_cost"),
  };

  const journals = {
    sales: await ensureJournal(transport, companyId, "INV", "Customer Invoices", "sale"),
    purchase: await ensureJournal(transport, companyId, "BILL", "Vendor Bills", "purchase"),
    bank: await ensureJournal(transport, companyId, "BNK1", "Bank", "bank", accounts.bank),
    cash: await ensureJournal(transport, companyId, "CASH", "Cash", "cash", accounts.bank),
    misc: await ensureJournal(transport, companyId, "MISC", "Miscellaneous", "general"),
  };

  await transport.write("res.company", [companyId], {
    property_account_receivable_id: accounts.receivable,
    property_account_payable_id: accounts.payable,
  }).catch(() => undefined);

  const accountCount = await transport.searchCount("account.account", []);
  const journalCount = await transport.searchCount("account.journal", []);
  console.log(JSON.stringify({ ok: true, companyId, accounts, journals, accountCount, journalCount }, null, 1));
}

main().catch((e) => { console.error("BOOTSTRAP_FAILED", e); process.exit(1); });
