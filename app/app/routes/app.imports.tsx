import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** R10 + R12: /app/imports — historical import jobs. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const jobs = await prisma.syncJob.findMany({
    where: { shopId: session.shop, source: { in: ["manual", "schedule", "reconciliation"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { jobs };
};

export default function Imports() {
  const { jobs } = useLoaderData<typeof loader>();
  return (
    <s-page heading="Imports">
      <s-section heading="Historical import jobs">
        {jobs.length === 0 ? <s-paragraph>No import jobs. (Historical import worker is queued as SyncJob rows; live run requires Odoo + Shopify.)</s-paragraph> : null}
        {jobs.map((j) => (
          <s-paragraph key={j.id}>{j.entityType} · {j.entityId} · {j.status} · {j.source}</s-paragraph>
        ))}
      </s-section>
    </s-page>
  );
}
