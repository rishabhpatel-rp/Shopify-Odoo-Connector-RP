import type { OdooCapabilities, OdooTransport } from "./index.js";

/** §22.6 Odoo Enterprise vs Community. */
export function hasEnterprise(cap: Pick<OdooCapabilities, "enterprise" | "edition">): boolean {
  return cap.enterprise === true || cap.edition === "enterprise";
}

/**
 * §22.6 capability-check helper named in plan. Returns true when an Enterprise-only
 * feature cannot run on this install (i.e. Enterprise required but not satisfied).
 */
export function requiresEnterprise(cap: Pick<OdooCapabilities, "enterprise" | "edition">): boolean {
  return !hasEnterprise(cap);
}

/** Throws E_ODOO_EDITION when an Enterprise-only feature is used on a non-Enterprise install. */
export function assertEnterprise(cap: Pick<OdooCapabilities, "enterprise" | "edition">, feature: string): void {
  if (!hasEnterprise(cap)) {
    throw new Error(`E_ODOO_EDITION: ${feature} requires Odoo Enterprise (edition=${cap.edition ?? "unknown"}). See docs/ERROR_CODES.md.`);
  }
}

const ENTERPRISE_MODULES = ["account_accountant", "web_enterprise", "sale_enterprise", "stock_enterprise", "mrp_enterprise", "website_enterprise", "helpdesk", "sale_subscription"];

/** Best-effort capability detection (§6.3, §22.6). Never throws; degrades with notes. */
export async function detectCapabilities(
  transport: OdooTransport,
  base: Pick<OdooCapabilities, "version" | "major" | "edition" | "adapter">,
): Promise<OdooCapabilities> {
  const notes: string[] = [];
  let modules: string[] = [];
  let enterprise = base.edition === "enterprise";
  let multiCompany = false;
  let warehouses: string[] = [];
  let currencies: string[] = [];

  try {
    const rows = await transport.searchRead("ir.module.module", { domain: [["state", "=", "installed"]], fields: ["name"], limit: 5000 });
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

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
