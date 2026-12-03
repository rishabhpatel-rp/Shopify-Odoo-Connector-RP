import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { resolveLocale, t, type Locale } from "../i18n";

/** Wave F4 nav IA. Shopify App Nav: single level (can't nest); grouped ordering. Wave E8 i18n. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  const locale = resolveLocale({ request });
  return { apiKey: process.env.SHOPIFY_API_KEY || "", locale };
};

/** Setup + Sync primary nav. Audit in top nav (setup-critical). Conflicts/Reports deep-linked from Logs/Status (UX plan §4.2). */
const NAV: Array<{ key: string; href: string }> = [
  { key: "nav.dashboard", href: "/app" },
  { key: "nav.connection", href: "/app/connection" },
  { key: "nav.settings", href: "/app/settings" },
  { key: "nav.mappings", href: "/app/mappings" },
  { key: "nav.audit", href: "/app/audit" },
  { key: "nav.status", href: "/app/status" },
  { key: "nav.records", href: "/app/records" },
  { key: "nav.logs", href: "/app/logs" },
  { key: "nav.imports", href: "/app/imports" },
  { key: "nav.matching", href: "/app/matching" },
  { key: "nav.rules", href: "/app/rules" },
];

export default function App() {
  const { apiKey, locale } = useLoaderData<typeof loader>() as { apiKey: string; locale: Locale };
  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        {/* s-app-nav only accepts s-link direct children; key on s-link is React-only reconciliation metadata */}
        {NAV.map((n) =>
          n.href === "/app"
            ? <s-link key={n.href} href={n.href} rel="home">{t(n.key, locale)}</s-link>
            : <s-link key={n.href} href={n.href}>{t(n.key, locale)}</s-link>
        )}
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
