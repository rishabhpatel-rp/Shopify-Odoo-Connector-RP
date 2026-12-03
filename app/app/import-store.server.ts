/**
 * Wave E6: Prisma `ImportRun` ↔ `ImportStore` adapter for `@shopify-odoo/sync` `processImport`.
 * Tenant-scoped by `shopId`. `progress`/`range` stored as JSON.
 */
import type { ImportRunRecord, ImportStore, ImportProgress, ImportStatus } from "@shopify-odoo/sync";
import { emptyImportProgress } from "@shopify-odoo/sync";
import prisma from "./db.server";

function toProgress(v: unknown): ImportProgress {
  const base = emptyImportProgress();
  if (!v || typeof v !== "object" || Array.isArray(v)) return base;
  const p = v as Partial<ImportProgress>;
  return {
    processed: Number(p.processed ?? 0) || 0,
    applied: Number(p.applied ?? 0) || 0,
    skipped: Number(p.skipped ?? 0) || 0,
    failed: Number(p.failed ?? 0) || 0,
    appliedIds: Array.isArray(p.appliedIds) ? p.appliedIds.map(String) : [],
    errors: Array.isArray(p.errors) ? p.errors.map(String) : [],
  };
}

export class PrismaImportStore implements ImportStore {
  constructor(private readonly shopId: string) {}

  async load(shopId: string, id: string): Promise<ImportRunRecord | null> {
    const row = await prisma.importRun.findFirst({ where: { id, shopId } });
    if (!row || row.shopId !== shopId) return null;
    return {
      id: row.id,
      shopId: row.shopId,
      entity: row.entity,
      range: (row.range && typeof row.range === "object" && !Array.isArray(row.range) ? row.range : {}) as Record<string, unknown>,
      status: row.status as ImportStatus,
      progress: toProgress(row.progress),
      cursor: row.cursor,
    };
  }

  async save(run: ImportRunRecord): Promise<void> {
    // Tenancy: never write cross-shop.
    if (run.shopId !== this.shopId) throw new Error("E_TENANT_ISOLATION: cross-shop import write blocked");
    await prisma.importRun.upsert({
      where: { id: run.id },
      create: {
        id: run.id,
        shopId: run.shopId,
        entity: run.entity,
        range: run.range as object,
        status: run.status,
        progress: run.progress as object,
        cursor: run.cursor,
      },
      update: {
        entity: run.entity,
        range: run.range as object,
        status: run.status,
        progress: run.progress as object,
        cursor: run.cursor,
      },
    });
  }
}
