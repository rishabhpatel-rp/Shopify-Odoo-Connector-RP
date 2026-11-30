import { Json2Transport } from "./json2-transport.js";
import { JsonRpcTransport } from "./json-rpc-transport.js";
import { XmlRpcTransport } from "./xml-rpc-transport.js";
import type { OdooTransport } from "./transport.js";
import type { OdooAdapter, OdooCapabilities, OdooCredentials, OdooEdition } from "./types.js";
import { majorFromVersionString } from "./version.js";

export function chooseAdapter(major: number | null, preferred?: OdooAdapter): OdooAdapter {
  if (preferred) return preferred;
  // Odoo 19+: JSON-2 is primary (section 6.1); RPC fallback. 16/17/18: legacy RPC.
  if (major !== null && major >= 19) return "json2";
  return "jsonrpc";
}

export function makeTransport(credentials: OdooCredentials, adapter: OdooAdapter): OdooTransport {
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

export async function connect(credentials: OdooCredentials, preferredAdapter?: OdooAdapter): Promise<{ transport: OdooTransport; capabilities: OdooCapabilities }> {
  const probe = new JsonRpcTransport(credentials);
  const version = await probe.serverVersion();
  const major = version.major ?? majorFromVersionString(version.version);
  const adapter = chooseAdapter(major, preferredAdapter);
  const transport = makeTransport(credentials, adapter);

  const capabilities: OdooCapabilities = {
    version: version.version,
    major,
    edition: detectEdition(version),
    adapter,
    externalApiAvailable: true,
    notes: [],
  };

  try {
    await transport.authenticate();
  } catch (err) {
    capabilities.externalApiAvailable = false;
    capabilities.notes.push(err instanceof Error ? err.message : String(err));
  }
  return { transport, capabilities };
}

export function detectEdition(version: { raw?: unknown; version?: string }): OdooEdition {
  const s = JSON.stringify(version.raw ?? version).toLowerCase();
  if (s.includes("enterprise")) return "enterprise";
  if (s.includes("community")) return "community";
  return "unknown";
}
