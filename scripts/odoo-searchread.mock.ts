import { MockOdoo } from "../tests/integration/mock-odoo.js";
import { connect } from "@shopify-odoo/odoo-client";

async function main(): Promise<void> {
  const versions = [
    { label: "Odoo16 (mock JSON-RPC)", version: "16.0", versionInfo: [16, 0, 0, "final", 0] as Array<number | string> },
    { label: "Odoo17 (mock JSON-RPC)", version: "17.0", versionInfo: [17, 0, 0, "final", 0] as Array<number | string> },
    { label: "Odoo18 (mock JSON-RPC)", version: "18.0", versionInfo: [18, 0, 0, "final", 0] as Array<number | string> },
    { label: "Odoo19 (mock JSON-2)", version: "19.0", versionInfo: [19, 0, 0, "final", 0, ""] as Array<number | string> },
  ];
  for (const v of versions) {
    const mock = new MockOdoo({ version: v.version, versionInfo: v.versionInfo, apiKey: "k", db: "d" });
    const url = await mock.start();
    try {
      const { transport, capabilities } = await connect({ url, db: "d", username: "u", apiKey: "k" });
      const rows = await transport.searchRead("res.partner", { fields: ["id", "name"], limit: 5 });
      console.log(
        JSON.stringify({
          ok: true,
          label: v.label,
          version: capabilities.version,
          major: capabilities.major,
          adapter: capabilities.adapter,
          searchReadReturned: rows.length,
        }),
      );
    } finally {
      await mock.stop();
    }
  }
}

void main();
