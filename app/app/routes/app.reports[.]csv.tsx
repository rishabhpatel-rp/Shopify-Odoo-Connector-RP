import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  objectsToCsv,
  syncJobsToCsv,
  syncLogsToCsv,
  entityLinksToCsv,
  conflictsToCsv,
  importRunsToCsv,
  csvResponseHeaders,
  type SyncJobRow,
  type SyncLogRow,
  type EntityLinkRow,
  type ConflictRow,
  type ImportRunRow,
} from "@shopify-odoo/sync";

const MAX_ROWS = 50_000;

/**
 * Phase 8 X5 — CSV report export. Tenant-scoped by session shop; HMAC/session auth required.
 * Output row count equals DB row count returned (capped at MAX_ROWS).
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "sync-jobs";

  let csv: string;
  let filename: string;

  switch (type) {
    case "sync-jobs": {
      const rows = await prisma.syncJob.findMany({ where: { shopId }, orderBy: { createdAt: "desc" }, take: MAX_ROWS });
      csv = syncJobsToCsv(rows as unknown as SyncJobRow[]);
      filename = `sync-jobs-${shopId}.csv`;
      break;
    }
    case "sync-logs": {
      const rows = await prisma.syncLog.findMany({ where: { shopId }, orderBy: { createdAt: "desc" }, take: MAX_ROWS });
      csv = syncLogsToCsv(rows as unknown as SyncLogRow[]);
      filename = `sync-logs-${shopId}.csv`;
      break;
    }
    case "entity-links": {
      const rows = await prisma.entityLink.findMany({ where: { shopId }, take: MAX_ROWS });
      csv = entityLinksToCsv(rows as unknown as EntityLinkRow[]);
      filename = `entity-links-${shopId}.csv`;
      break;
    }
    case "conflicts": {
      const rows = await prisma.conflictRecord.findMany({ where: { shopId }, take: MAX_ROWS });
      csv = conflictsToCsv(rows as unknown as ConflictRow[]);
      filename = `conflicts-${shopId}.csv`;
      break;
    }
    case "audit-findings": {
      const runId = url.searchParams.get("runId") ?? "";
      const run = runId
        ? await prisma.auditRun.findFirst({ where: { id: runId, shopId } })
        : await prisma.auditRun.findFirst({ where: { shopId }, orderBy: { createdAt: "desc" } });
      const findings = Array.isArray(run?.findings) ? (run.findings as Array<Record<string, unknown>>) : [];
      const rows = findings.map((f) => ({
        type: String(f["type"] ?? ""),
        entity: String(f["entity"] ?? ""),
        severity: String(f["severity"] ?? ""),
        message: String(f["message"] ?? ""),
      }));
      csv = objectsToCsv(rows, ["type", "entity", "severity", "message"]);
      filename = `audit-findings-${shopId}.csv`;
      break;
    }
    case "imports": {
      const rows = await prisma.importRun.findMany({ where: { shopId }, take: MAX_ROWS });
      csv = importRunsToCsv(rows as unknown as ImportRunRow[]);
      filename = `import-runs-${shopId}.csv`;
      break;
    }
    default:
      return new Response(JSON.stringify({ error: "E_REPORT_UNKNOWN_TYPE" }), { status: 400, headers: { "content-type": "application/json" } });
  }

  return new Response(csv, { status: 200, headers: csvResponseHeaders(filename) });
};
