import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { useRef } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import {
  connect,
  decryptOdooCredentials,
  diagnoseOdooError,
  encryptOdooCredentials,
  hasEnterprise,
  requiresEnterprise,
  redact,
} from "@shopify-odoo/odoo-client";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { resolveLocale, t, type Locale } from "../i18n";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({ request });
  const [row, taxCount] = await Promise.all([
    prisma.odooConnection.findFirst({ where: { shopId }, orderBy: { updatedAt: "desc" } }),
    prisma.taxMapping.count({ where: { shopId, enabled: true } }),
  ]);
  return {
    shopId,
    locale,
    taxMapped: taxCount > 0,
    connection: row
      ? {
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
          enterprise: Boolean((row.capabilities as { enterprise?: boolean } | null)?.enterprise),
        }
      : null,
  };
};

type SmokeCounts = { partners: number; products: number };
type ActionResult =
  | { ok: true; message: string; adapter?: string; version?: string; edition?: string; enterpriseBlocked?: boolean; smoke?: SmokeCounts }
  | { ok: false; code: string; message: string; fix?: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "test");

  if (intent === "disconnect") {
    await prisma.odooConnection.deleteMany({ where: { shopId } });
    return { ok: true, message: "Disconnected from Odoo. Sensitive connection data was removed." };
  }

  const url = String(form.get("url") ?? "").trim();
  const db = String(form.get("db") ?? "").trim();
  const username = String(form.get("username") ?? "").trim();
  const apiKey = String(form.get("apiKey") ?? "");

  // ---- Re-test saved connection (no re-entering creds) ----
  if (intent === "retest" || intent === "rotate_key") {
    const row = await prisma.odooConnection.findFirst({ where: { shopId }, orderBy: { updatedAt: "desc" } });
    if (!row) return { ok: false, code: "E_ODOO_CONFIG", message: "No saved connection to re-test." };
    const saved = decryptOdooCredentials({ shopId, url: row.url, db: row.db, username: row.username, apiKeyEnc: row.apiKeyEnc });
    let testKey = saved.apiKey;
    // rotate API key: validate the NEW key, then store re-encrypted envelope
    const newKey = String(form.get("newApiKey") ?? "").trim();
    if (intent === "rotate_key") {
      if (!newKey) return { ok: false, code: "E_ODOO_CONFIG", message: "New API key is required to rotate." };
      testKey = newKey;
    }
    try {
      const { transport, capabilities } = await connect({ url: saved.url, db: saved.db, username: saved.username, apiKey: testKey });
      if (!capabilities.externalApiAvailable) {
        const diag = diagnoseOdooError(new Error(capabilities.notes[0] ?? "Authentication failed"));
        return { ok: false, code: diag.code, message: diag.userMessage, fix: diag.fix };
      }
      const versionInfo = await transport.serverVersion();
      const update: Record<string, unknown> = { status: "ok", lastCheckedAt: new Date(), lastErrorCode: null, lastErrorMessage: null, version: versionInfo.version, major: versionInfo.major, edition: capabilities.edition, adapter: capabilities.adapter };
      if (intent === "rotate_key") update["apiKeyEnc"] = encryptOdooCredentials({ shopId, url: saved.url, db: saved.db, username: saved.username, apiKey: testKey }).apiKeyEnc;
      await prisma.odooConnection.update({ where: { id: row.id }, data: update });
      return { ok: true, message: intent === "rotate_key" ? "API key rotated." : "Connection re-tested OK.", adapter: capabilities.adapter, version: versionInfo.version, edition: capabilities.edition };
    } catch (err) {
      const diag = diagnoseOdooError(err);
      return { ok: false, code: diag.code, message: diag.userMessage, fix: diag.fix };
    }
  }

  if (!url || !db || !username || !apiKey) {
    return { ok: false, code: "E_ODOO_CONFIG", message: "Incomplete Odoo connection." };
  }

  try {
    const { transport, capabilities } = await connect({ url, db, username, apiKey });
    if (!capabilities.externalApiAvailable) {
      const note = capabilities.notes[0] ?? "Authentication failed";
      const diag = diagnoseOdooError(new Error(note));
      await prisma.odooConnection.upsert({
        where: { shopId_url_db: { shopId, url, db } },
        create: {
          shopId,
          url,
          db,
          username,
          apiKeyEnc: encryptOdooCredentials({ shopId, url, db, username, apiKey }).apiKeyEnc,
          status: "error",
          lastErrorCode: diag.code,
          lastErrorMessage: diag.userMessage,
          lastCheckedAt: new Date(),
          capabilities: {},
        },
        update: {
          username,
          status: "error",
          lastErrorCode: diag.code,
          lastErrorMessage: diag.userMessage,
          lastCheckedAt: new Date(),
        },
      });
      return { ok: false, code: diag.code, message: diag.userMessage, fix: diag.fix };
    }

    const versionInfo = await transport.serverVersion();
    const stored = encryptOdooCredentials({ shopId, url, db, username, apiKey });
    await prisma.odooConnection.upsert({
      where: { shopId_url_db: { shopId, url, db } },
      create: {
        shopId,
        url,
        db,
        username,
        apiKeyEnc: stored.apiKeyEnc,
        version: versionInfo.version,
        major: versionInfo.major,
        edition: capabilities.edition,
        adapter: capabilities.adapter,
        hosting: capabilities.hosting ?? null,
        capabilities: {
          enterprise: hasEnterprise(capabilities),
          modules: capabilities.modules ?? [],
          multiCompany: capabilities.multiCompany ?? false,
          warehouses: capabilities.warehouses ?? [],
          currencies: capabilities.currencies ?? [],
        },
        status: "ok",
        lastCheckedAt: new Date(),
        lastErrorCode: null,
        lastErrorMessage: null,
      },
      update: {
        username,
        apiKeyEnc: stored.apiKeyEnc,
        version: versionInfo.version,
        major: versionInfo.major,
        edition: capabilities.edition,
        adapter: capabilities.adapter,
        hosting: capabilities.hosting ?? null,
        capabilities: {
          enterprise: hasEnterprise(capabilities),
          modules: capabilities.modules ?? [],
          multiCompany: capabilities.multiCompany ?? false,
          warehouses: capabilities.warehouses ?? [],
          currencies: capabilities.currencies ?? [],
        },
        status: "ok",
        lastCheckedAt: new Date(),
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    });

    // F2: smoke counts after successful test/save.
    const smoke: SmokeCounts = {
      partners: await transport.searchCount("res.partner", []),
      products: await transport.searchCount("product.template", []),
    };
    return {
      ok: true,
      message: intent === "save" ? "Connection saved." : "Connection OK.",
      adapter: capabilities.adapter,
      version: versionInfo.version,
      edition: capabilities.edition,
      enterpriseBlocked: requiresEnterprise(capabilities),
      smoke,
    };
  } catch (err) {
    const diag = diagnoseOdooError(err);
    void redact(err);
    return { ok: false, code: diag.code, message: diag.userMessage, fix: diag.fix };
  }
};

export default function ConnectionPage() {
  type ConnectionRow = { url: string; db: string; username: string; status: string; version: string | null; adapter: string | null; edition: string | null; lastErrorCode: string | null; lastErrorMessage: string | null; lastCheckedAt: string | null; enterprise: boolean } | null;
  const { connection, shopId, locale, taxMapped } = useLoaderData<typeof loader>() as { connection: ConnectionRow; shopId: string; locale: Locale; taxMapped: boolean };
  const actionData = useActionData<typeof action>();
  const intentRef = useRef<HTMLInputElement>(null);

  return (
    <s-page heading={t("connection.title", locale)}>
      <s-section heading={t("connection.credentials", locale)}>
        <s-paragraph>Shop: {shopId}. {t("connection.encryptedNote", locale)}</s-paragraph>
        <s-paragraph color="subdued">Supported Odoo versions: 16, 17, 18, and 19 (Community or Enterprise). Use an API key (or password) for the username above.</s-paragraph>
        <Form method="post">
          <s-stack direction="block" gap="base">
            <s-url-field
              label={t("connection.url", locale)}
              name="url"
              value={connection?.url ?? ""}
              placeholder="https://odoo.example.com"
              required
            />
            <s-text-field label={t("connection.database", locale)} name="db" value={connection?.db ?? ""} required />
            <s-text-field label={t("connection.username", locale)} name="username" value={connection?.username ?? ""} required />
            <s-password-field label={t("connection.apiKey", locale)} name="apiKey" autocomplete="off" required />
            <input type="hidden" name="intent" defaultValue="test" ref={intentRef} />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="secondary" onClick={() => { if (intentRef.current) intentRef.current.value = "test"; }}>
                {t("connection.test", locale)}
              </s-button>
              <s-button type="submit" variant="primary" onClick={() => { if (intentRef.current) intentRef.current.value = "save"; }}>
                Save
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading={t("connection.status", locale)}>
        {actionData?.ok === true ? (
          <s-banner tone="success">
            {actionData.message}
            {actionData.version ? ` Version ${actionData.version}` : ""}
            {actionData.adapter ? ` · adapter ${actionData.adapter}` : ""}
            {actionData.edition ? ` · ${actionData.edition}` : ""}
            {actionData.enterpriseBlocked
              ? " · Enterprise-only features will be gated on Community."
              : ""}
            {actionData.smoke ? ` · smoke: partners ${actionData.smoke.partners}, products ${actionData.smoke.products}` : ""}
          </s-banner>
        ) : null}
        {actionData?.ok === false ? (
          <s-banner tone="critical">
            [{actionData.code}] {actionData.message}
            {actionData.fix ? ` Fix: ${actionData.fix}` : ""}
          </s-banner>
        ) : null}
        {connection ? (
          <s-paragraph>
            <s-badge tone={connection.status === "ok" ? "success" : connection.status === "error" ? "critical" : "warning"}>
              {connection.status === "ok" ? "Connected" : connection.status === "error" ? "Error" : "Not set up"}
            </s-badge>
            {connection.version ? ` · ${connection.version}` : ""}
            {connection.adapter ? ` · ${connection.adapter}` : ""}
            {connection.lastCheckedAt ? ` · checked ${connection.lastCheckedAt}` : ""}
          </s-paragraph>
        ) : (
          <s-paragraph>{t("connection.noSaved", locale)}</s-paragraph>
        )}
        {connection?.lastErrorCode ? (
          <s-paragraph>
            Last error: [{connection.lastErrorCode}] {connection.lastErrorMessage}
          </s-paragraph>
        ) : null}
        <s-paragraph>
          Version {connection?.version ?? "—"} · adapter {connection?.adapter ?? "—"} · edition {connection?.edition ?? "—"}
          {connection?.enterprise ? "" : " · Community: Enterprise features gated."}
        </s-paragraph>
        {!taxMapped ? <s-banner tone="warning">{t("home.mapTaxes", locale)} <s-link href="/app/mappings">{t("connection.mapTaxesLocations", locale)}</s-link></s-banner> : <s-paragraph><s-link href="/app/mappings">{t("connection.mapTaxesLocations", locale)}</s-link></s-paragraph>}

        {connection ? (
          <s-stack direction="block" gap="base">
            <s-paragraph color="subdued">Supports Odoo 16–19.</s-paragraph>
            {/* Re-test saved connection (no re-entering creds) */}
            <Form method="post"><input type="hidden" name="intent" value="retest" /><s-button type="submit" variant="secondary">Re-test saved connection</s-button></Form>
            {/* Rotate API key: validate new key then store re-encrypted */}
            <Form method="post">
              <input type="hidden" name="intent" value="rotate_key" />
              <s-stack direction="inline" gap="base">
              <s-password-field label="New API key" name="newApiKey" autocomplete="off" />
              <s-button type="submit" variant="secondary">Rotate API key</s-button>
            </s-stack>
          </Form>
          <Form method="post" onSubmit={(event) => { if (!window.confirm("Disconnect from Odoo and remove sensitive connection data?")) event.preventDefault(); }}>
            <input type="hidden" name="intent" value="disconnect" />
            <s-button type="submit" variant="secondary" tone="critical">Disconnect</s-button>
          </Form>
        </s-stack>
      ) : null}
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
