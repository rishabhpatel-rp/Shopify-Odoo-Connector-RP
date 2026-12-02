import { connect, diagnoseOdooError, hasEnterprise, OdooError, redact, requiresEnterprise } from "@shopify-odoo/odoo-client";

const LABELS = ["ODOO16", "ODOO17", "ODOO18", "ODOO19"] as const;

interface Creds { url: string; db: string; username: string; apiKey: string }

function credsFor(label: string): Creds | null {
  const url = process.env[`${label}_ODOO_URL`] ?? "";
  const db = process.env[`${label}_ODOO_DB`] ?? "";
  const username = process.env[`${label}_ODOO_USERNAME`] ?? "";
  const apiKey = process.env[`${label}_ODOO_API_KEY`] ?? "";
  if (!url || !db || !username || !apiKey) return null;
  return { url, db, username, apiKey };
}

async function checkOne(label: string): Promise<Record<string, unknown>> {
  const creds = credsFor(label);
  if (!creds) return { label, ok: false, error: "E_ODOO_CONFIG", message: "missing creds" };

  try {
    const { transport, capabilities } = await connect(creds);
    const version = await transport.serverVersion();

    // CREATE
    const tag = `__connector_crud_${label}_${Date.now()}`;
    const created = await transport.create("res.partner", { name: tag, is_company: true, type: "contact" });
    const id = Array.isArray(created) ? created[0]! : created;

    // READ
    const read = await transport.read("res.partner", [id], ["id", "name", "is_company"]);
    const readOk = read.length === 1 && String(read[0]?.["name"] ?? "") === tag;

    // DELETE
    const removed = await transport.unlink("res.partner", [id]);
    const after = await transport.searchRead("res.partner", { domain: [["id", "=", id]], fields: ["id"], limit: 1 });
    const deletedOk = removed === true && after.length === 0;

    return {
      label,
      ok: readOk && deletedOk,
      version: version.version,
      major: version.major,
      adapter: capabilities.adapter,
      edition: capabilities.edition,
      enterprise: hasEnterprise(capabilities),
      enterpriseFeatureBlocked: requiresEnterprise(capabilities),
      multiCompany: capabilities.multiCompany ?? null,
      modulesCount: capabilities.modules?.length ?? null,
      warehouses: capabilities.warehouses ?? null,
      externalApiAvailable: capabilities.externalApiAvailable,
      capabilityNotes: capabilities.notes,
      createdReadDeletedPartner: { createdId: id, readOk, deletedOk },
    };
  } catch (err) {
    const diag = diagnoseOdooError(err);
    return {
      label,
      ok: false,
      error: err instanceof OdooError ? err.code : "E_UNKNOWN",
      message: err instanceof Error ? err.message : String(err),
      diagnostic: diag,
    };
  }
}

async function main(): Promise<void> {
  const results: Record<string, unknown>[] = [];
  for (const label of LABELS) results.push(await checkOne(label));
  const out = { ok: results.every((r) => r["ok"] === true), results };
  console.log(JSON.stringify(redact(out), null, 2));
  if (!out.ok) process.exit(1);
}

void main();
