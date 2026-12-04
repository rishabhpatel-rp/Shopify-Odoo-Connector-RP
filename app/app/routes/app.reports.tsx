import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** Phase 8 X5 — CSV reports page. CSV export at /app/reports.csv?type=... */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const createdAt =
    from || to
      ? {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to ? { lte: new Date(to) } : {}),
        }
      : undefined;

  const [syncJobs, syncLogs, entityLinks, conflicts, imports] = await Promise.all([
    prisma.syncJob.count({ where: { shopId, ...(createdAt ? { createdAt } : {}) } }),
    prisma.syncLog.count({ where: { shopId, ...(createdAt ? { createdAt } : {}) } }),
    prisma.entityLink.count({ where: { shopId } }),
    prisma.conflictRecord.count({ where: { shopId } }),
    prisma.importRun.count({ where: { shopId } }),
  ]);

  return {
    counts: { syncJobs, syncLogs, entityLinks, conflicts, imports },
    from: from ?? "",
    to: to ?? "",
  };
};

export default function Reports() {
  const { counts, from, to } = useLoaderData<typeof loader>();
  const base = "/app/reports.csv";
  const q = [from ? `from=${encodeURIComponent(from)}` : "", to ? `to=${encodeURIComponent(to)}` : ""].filter(Boolean).join("&");
  const withRange = (type: string) => `${base}?type=${type}${q ? `&${q}` : ""}`;

  return (
    <s-page heading="CSV reports" inlineSize="small">
      <s-section heading="Date range" subheading="Optional filter for time-based exports.">
        <form method="get">
          <s-stack direction="inline" gap="base">
            <s-text-field label="From (ISO date)" name="from" value={from} />
            <s-text-field label="To (ISO date)" name="to" value={to} />
            <s-button type="submit" variant="secondary">Apply</s-button>
          </s-stack>
        </form>
      </s-section>
      <s-section heading="Download reports" subheading="Tenant-scoped CSV exports; counts match the database.">
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="secondary" href={withRange("sync-jobs")}>Sync jobs</s-button>
            <s-text color="subdued">{counts.syncJobs} rows</s-text>
          </s-stack>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="secondary" href={withRange("sync-logs")}>Sync logs</s-button>
            <s-text color="subdued">{counts.syncLogs} rows</s-text>
          </s-stack>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="secondary" href={`${base}?type=entity-links`}>Entity links</s-button>
            <s-text color="subdued">{counts.entityLinks} rows</s-text>
          </s-stack>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="secondary" href={`${base}?type=conflicts`}>Conflicts</s-button>
            <s-text color="subdued">{counts.conflicts} rows</s-text>
          </s-stack>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="secondary" href={`${base}?type=imports`}>Import runs</s-button>
            <s-text color="subdued">{counts.imports} rows</s-text>
          </s-stack>
        </s-stack>
      </s-section>
    </s-page>
  );
}
