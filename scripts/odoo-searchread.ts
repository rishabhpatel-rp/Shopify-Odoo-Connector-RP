import { connect, OdooError, redact } from "@shopify-odoo/odoo-client";

interface Args {
  url?: string;
  db?: string;
  user?: string;
  key?: string;
  adapter?: "json2" | "jsonrpc" | "xmlrpc";
  model?: string;
  label?: string;
}

function parseArgs(argv: string[]): Args {
  const out: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url") out.url = argv[++i];
    else if (a === "--db") out.db = argv[++i];
    else if (a === "--user") out.user = argv[++i];
    else if (a === "--key") out.key = argv[++i];
    else if (a === "--adapter") out.adapter = argv[++i] as Args["adapter"];
    else if (a === "--model") out.model = argv[++i];
    else if (a === "--label") out.label = argv[++i];
  }
  return out;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const url = args.url ?? process.env["ODOO_URL"] ?? "";
  const db = args.db ?? process.env["ODOO_DB"] ?? "";
  const user = args.user ?? process.env["ODOO_USERNAME"] ?? "";
  const key = args.key ?? process.env["ODOO_API_KEY"] ?? "";
  const model = args.model ?? "res.partner";

  if (!url || !db || !user || !key) {
    console.error(JSON.stringify({ ok: false, error: "E_ODOO_CONFIG", message: "need --url --db --user --key (or ODOO_* env)" }));
    process.exit(2);
  }

  const label = args.label ?? url;
  try {
    const { transport, capabilities } = await connect({ url, db, username: user, apiKey: key }, args.adapter);
    const version = await transport.serverVersion();
    const rows = await transport.searchRead(model, { fields: ["id", "name"], limit: 5 });
    const count = await transport.searchCount(model, []).catch(() => null);
    const output = {
      ok: true,
      label,
      version: version.version,
      major: version.major,
      adapter: capabilities.adapter,
      edition: capabilities.edition,
      externalApiAvailable: capabilities.externalApiAvailable,
      model,
      searchReadReturned: rows.length,
      searchCount: count,
      sample: redact(rows.slice(0, 2)),
    };
    console.log(JSON.stringify(output, null, 2));
  } catch (err) {
    const e = err instanceof OdooError ? { code: err.code, message: err.message, httpStatus: err.httpStatus } : { code: "E_UNKNOWN", message: String(err) };
    console.error(JSON.stringify({ ok: false, label, error: redact(e) }, null, 2));
    process.exit(1);
  }
}

void main();
