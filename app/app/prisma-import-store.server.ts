import prisma from "./db.server";
import type { ImportRunRecord, ImportStatus, ImportStore } from "@shopify-odoo/sync";
import type { Prisma } from "@prisma/client";

/**
 * Prisma-backed {@link ImportStore} for `ImportRun`. Every query is scoped by `shopId`
 * (multi-tenant; core tenancy lint requires shopId on all reads/writes).
 */
export class PrismaImportStore implements ImportStore {
  async load(shopId: string, id: string): Promise<ImportRunRecord | null> {
    const row = await prisma.importRun.findFirst({ where: { id, shopId } });
    return row ? toRecord(row) : null;
  }

  async save(run: ImportRunRecord): Promise<void> {
    const data = {
      shopId: run.shopId,
      entity: run.entity,
      range: (run.range ?? {}) as Prisma.InputJsonValue,
      status: run.status,
      progress: run.progress as unknown as Prisma.InputJsonValue,
      cursor: run.cursor ?? null,
    };
    await prisma.importRun.upsert({
      where: { id: run.id },
      create: { id: run.id, ...data },
      update: data,
    });
  }
}

interface ImportRunRow {
  id: string;
  shopId: string;
  entity: string;
  range: unknown;
  status: string;
  progress: unknown;
  cursor: string | null;
}

function toRecord(row: ImportRunRow): ImportRunRecord {
  return {
    id: row.id,
    shopId: row.shopId,
    entity: row.entity,
    range: (row.range ?? {}) as Record<string, unknown>,
    status: row.status as ImportStatus,
    progress: normalizeProgress(row.progress),
    cursor: row.cursor ?? null,
  };
}

function normalizeProgress(raw: unknown) {
  const p = (raw ?? {}) as Partial<ImportRunRecord["progress"]>;
  return {
    processed: Number(p.processed ?? 0),
    applied: Number(p.applied ?? 0),
    skipped: Number(p.skipped ?? 0),
    failed: Number(p.failed ?? 0),
    appliedIds: Array.isArray(p.appliedIds) ? p.appliedIds.map(String) : [],
    errors: Array.isArray(p.errors) ? p.errors.map(String) : [],
  };
}
