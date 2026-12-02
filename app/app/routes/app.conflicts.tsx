import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** R10: /app/conflicts — sync conflicts / errors needing review. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const conflicts = await prisma.syncLog.findMany({
    where: { shopId: session.shop, level: { in: ["warn", "error"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { conflicts };
};

export default function Conflicts() {
  const { conflicts } = useLoaderData<typeof loader>();
  return (
    <s-page heading="Conflicts">
      <s-section heading="Conflicts & errors">
        {conflicts.length === 0 ? <s-paragraph>No conflicts.</s-paragraph> : null}
        {conflicts.map((c) => (
          <s-paragraph key={c.id}>{c.level} · {c.entity ?? ""} {c.entityId ?? ""} · {c.message}</s-paragraph>
        ))}
      </s-section>
    </s-page>
  );
}
