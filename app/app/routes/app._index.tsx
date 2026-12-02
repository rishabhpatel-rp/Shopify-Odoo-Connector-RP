import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const res = await admin.graphql(
    `#graphql
    query OdooConnectorShop {
      shop {
        name
        myshopifyDomain
        plan {
          publicDisplayName
          partnerDevelopment
          shopifyPlus
        }
      }
    }`,
  );
  const json = (await res.json()) as {
    data?: {
      shop?: {
        name?: string;
        myshopifyDomain?: string;
        plan?: {
          publicDisplayName?: string;
          partnerDevelopment?: boolean;
          shopifyPlus?: boolean;
        };
      };
    };
  };
  return { shop: json.data?.shop ?? null, shopId: session.shop };
};

export default function Index() {
  const { shop, shopId } = useLoaderData<typeof loader>();
  return (
    <s-page heading="Odoo Connector">
      <s-section heading="Connection">
        <s-paragraph>
          {shop?.name
            ? `Connected to ${shop.name} (${shop.myshopifyDomain ?? shopId}).`
            : "Shopify ↔ Odoo connector — install complete."}
        </s-paragraph>
        {shop?.plan?.publicDisplayName ? (
          <s-paragraph>Plan: {shop.plan.publicDisplayName}</s-paragraph>
        ) : null}
        {shop?.plan?.shopifyPlus ? <s-paragraph>Shopify Plus: yes (B2B features available).</s-paragraph> : null}
        <s-paragraph>
          <s-link href="/app/connection">Configure Odoo connection</s-link>
        </s-paragraph>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
