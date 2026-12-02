import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Dashboard</s-link>
        <s-link href="/app/connection">Connection</s-link>
        <s-link href="/app/settings">Settings</s-link>
        <s-link href="/app/mappings">Mappings</s-link>
        <s-link href="/app/records">Records</s-link>
        <s-link href="/app/logs">Logs</s-link>
        <s-link href="/app/status">Status</s-link>
        <s-link href="/app/audit">Audit</s-link>
        <s-link href="/app/matching">Matching</s-link>
        <s-link href="/app/imports">Imports</s-link>
        <s-link href="/app/rules">Rules</s-link>
        <s-link href="/app/conflicts">Conflicts</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
