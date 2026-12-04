import { toCsv, type CsvColumn } from "./csv.js";

/**
 * Phase 8 X5 — CSV reports built from tenant-scoped rows (caller passes only this shop's rows).
 * Row counts always equal input counts ("reports match DB counts"); counts are never re-derived.
 * No PII beyond what is already stored; secrets are never present on these rows.
 */

// --- input shapes (structural; satisfied by Prisma rows) ---
export interface SyncJobRow {
  id: string;
  shopId: string;
  entityType: string;
  entityId: string;
  direction: string;
  status: string;
  attempts: number;
  source: string;
  idempotencyKey?: string | null;
  error?: string | null;
  lastError?: string | null;
  startedAt?: Date | string | null;
  finishedAt?: Date | string | null;
  createdAt: Date | string;
}

export interface SyncLogRow {
  id: string;
  shopId: string;
  jobId?: string | null;
  level: string;
  entity?: string | null;
  entityId?: string | null;
  code?: string | null;
  message: string;
  createdAt: Date | string;
}

export interface EntityLinkRow {
  id: string;
  shopId: string;
  entityType: string;
  shopifyId: string;
  odooModel: string;
  odooId: string;
  status: string;
  lastWrittenBy?: string | null;
  lastSyncedAt?: Date | string | null;
}

export interface ConflictRow {
  id: string;
  shopId: string;
  entity: string;
  field: string;
  resolution?: string | null;
  resolvedAt?: Date | string | null;
  createdAt: Date | string;
}

export interface ImportRunRow {
  id: string;
  shopId: string;
  entity: string;
  status: string;
  cursor?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

const SYNC_JOB_COLUMNS: CsvColumn<SyncJobRow>[] = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entityType", value: (r) => r.entityType },
  { header: "entityId", value: (r) => r.entityId },
  { header: "direction", value: (r) => r.direction },
  { header: "status", value: (r) => r.status },
  { header: "attempts", value: (r) => r.attempts },
  { header: "source", value: (r) => r.source },
  { header: "error", value: (r) => r.error ?? r.lastError ?? null },
  { header: "startedAt", value: (r) => iso(r.startedAt) },
  { header: "finishedAt", value: (r) => iso(r.finishedAt) },
  { header: "createdAt", value: (r) => iso(r.createdAt) },
];

const SYNC_LOG_COLUMNS: CsvColumn<SyncLogRow>[] = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "jobId", value: (r) => r.jobId ?? null },
  { header: "level", value: (r) => r.level },
  { header: "entity", value: (r) => r.entity ?? null },
  { header: "entityId", value: (r) => r.entityId ?? null },
  { header: "code", value: (r) => r.code ?? null },
  { header: "message", value: (r) => r.message },
  { header: "createdAt", value: (r) => iso(r.createdAt) },
];

const ENTITY_LINK_COLUMNS: CsvColumn<EntityLinkRow>[] = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entityType", value: (r) => r.entityType },
  { header: "shopifyId", value: (r) => r.shopifyId },
  { header: "odooModel", value: (r) => r.odooModel },
  { header: "odooId", value: (r) => r.odooId },
  { header: "status", value: (r) => r.status },
  { header: "lastWrittenBy", value: (r) => r.lastWrittenBy ?? null },
  { header: "lastSyncedAt", value: (r) => iso(r.lastSyncedAt) },
];

const CONFLICT_COLUMNS: CsvColumn<ConflictRow>[] = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entity", value: (r) => r.entity },
  { header: "field", value: (r) => r.field },
  { header: "resolution", value: (r) => r.resolution ?? null },
  { header: "resolvedAt", value: (r) => iso(r.resolvedAt) },
  { header: "createdAt", value: (r) => iso(r.createdAt) },
];

const IMPORT_RUN_COLUMNS: CsvColumn<ImportRunRow>[] = [
  { header: "id", value: (r) => r.id },
  { header: "shopId", value: (r) => r.shopId },
  { header: "entity", value: (r) => r.entity },
  { header: "status", value: (r) => r.status },
  { header: "cursor", value: (r) => r.cursor ?? null },
  { header: "createdAt", value: (r) => iso(r.createdAt) },
  { header: "updatedAt", value: (r) => iso(r.updatedAt) },
];

function iso(v: Date | string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

export function syncJobsToCsv(rows: readonly SyncJobRow[]): string {
  return toCsv(rows, SYNC_JOB_COLUMNS);
}
export function syncLogsToCsv(rows: readonly SyncLogRow[]): string {
  return toCsv(rows, SYNC_LOG_COLUMNS);
}
export function entityLinksToCsv(rows: readonly EntityLinkRow[]): string {
  return toCsv(rows, ENTITY_LINK_COLUMNS);
}
export function conflictsToCsv(rows: readonly ConflictRow[]): string {
  return toCsv(rows, CONFLICT_COLUMNS);
}
export function importRunsToCsv(rows: readonly ImportRunRow[]): string {
  return toCsv(rows, IMPORT_RUN_COLUMNS);
}

/** Simple counts by key; row counts are reported separately so reports can be checked against DB. */
export function countBy<T>(rows: readonly T[], key: (row: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = key(r);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

export interface ReportSummary {
  total: number;
  byStatus: Record<string, number>;
}

export function summarize(rows: readonly { status: string }[]): ReportSummary {
  return { total: rows.length, byStatus: countBy(rows, (r) => r.status) };
}

/** CSV content type + filename header value for HTTP responses. */
export function csvResponseHeaders(filename: string): Record<string, string> {
  return {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
  };
}
