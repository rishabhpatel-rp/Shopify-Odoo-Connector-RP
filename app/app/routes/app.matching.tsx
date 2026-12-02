import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** R10: /app/matching — review EntityLink rows (matching). */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const links = await prisma.entityLink.findMany({ where: { shopId: session.shop }, orderBy: { lastSyncedAt: "desc" }, take: 100 });
  return { links };
};

export default function Matching() {
  const { links } = useLoaderData<typeof loader>();
  return (
    <s-page heading="Matching">
      <s-section heading="Entity links">
        {links.length === 0 ? <s-paragraph>No matches yet.</s-paragraph> : null}
        {links.map((l) => (
          <s-paragraph key={l.id}>{l.entityType} · {l.shopifyId} ↔ {l.odooModel}#{l.odooId} · {l.status}</s-paragraph>
        ))}
      </s-section>
    </s-page>
  );
}
