import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import {
  connect,
  diagnoseOdooError,
  encryptOdooCredentials,
  hasEnterprise,
  requiresEnterprise,
  redact,
} from "@shopify-odoo/odoo-client";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const row = await prisma.odooConnection.findFirst({
    where: { shopId },
    orderBy: { updatedAt: "desc" },
  });
  return {
    shopId,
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

type ActionResult =
  | { ok: true; message: string; adapter?: string; version?: string; enterpriseBlocked?: boolean }
  | { ok: false; code: string; message: string; fix?: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "test");
  const url = String(form.get("url") ?? "").trim();
  const db = String(form.get("db") ?? "").trim();
  const username = String(form.get("username") ?? "").trim();
  const apiKey = String(form.get("apiKey") ?? "");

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

    return {
      ok: true,
      message: intent === "save" ? "Connection saved." : "Connection OK.",
      adapter: capabilities.adapter,
      version: versionInfo.version,
      enterpriseBlocked: requiresEnterprise(capabilities),
    };
  } catch (err) {
    const diag = diagnoseOdooError(err);
    void redact(err);
    return { ok: false, code: diag.code, message: diag.userMessage, fix: diag.fix };
  }
};

export default function ConnectionPage() {
  const { connection, shopId } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <s-page heading="Odoo connection">
      <s-section heading="Credentials">
        <s-paragraph>Shop: {shopId}. API key is encrypted at rest; never shown after save.</s-paragraph>
        <Form method="post">
          <s-stack direction="block" gap="base">
            <s-url-field
              label="Odoo URL"
              name="url"
              value={connection?.url ?? ""}
              placeholder="https://odoo.example.com"
              required
            />
            <s-text-field label="Database" name="db" value={connection?.db ?? ""} required />
            <s-text-field label="Username" name="username" value={connection?.username ?? ""} required />
            <s-password-field label="API key" name="apiKey" autocomplete="off" required />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" name="intent" value="test" variant="secondary">
                Test connection
              </s-button>
              <s-button type="submit" name="intent" value="save" variant="primary">
                Save
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="Status">
        {actionData?.ok === true ? (
          <s-banner tone="success">
            {actionData.message}
            {actionData.version ? ` Version ${actionData.version}` : ""}
            {actionData.adapter ? ` · adapter ${actionData.adapter}` : ""}
            {actionData.enterpriseBlocked
              ? " · Enterprise-only features will be gated on Community."
              : ""}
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
            Last status: {connection.status}
            {connection.version ? ` · ${connection.version}` : ""}
            {connection.adapter ? ` · ${connection.adapter}` : ""}
            {connection.lastCheckedAt ? ` · checked ${connection.lastCheckedAt}` : ""}
          </s-paragraph>
        ) : (
          <s-paragraph>No saved connection yet.</s-paragraph>
        )}
        {connection?.lastErrorCode ? (
          <s-paragraph>
            Last error: [{connection.lastErrorCode}] {connection.lastErrorMessage}
          </s-paragraph>
        ) : null}
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
