-- DropIndex
DROP INDEX IF EXISTS "EntityLink_shopId_entityType_shopifyGid_key";

-- AlterTable EntityLink: add shopifyId safely (backfill from shopifyGid)
ALTER TABLE "EntityLink" ADD COLUMN IF NOT EXISTS "shopifyId" TEXT;
ALTER TABLE "EntityLink" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ok';
UPDATE "EntityLink" SET "shopifyId" = COALESCE("shopifyId", "shopifyGid", '') WHERE "shopifyId" IS NULL;
ALTER TABLE "EntityLink" ALTER COLUMN "shopifyId" SET NOT NULL;
ALTER TABLE "EntityLink" ALTER COLUMN "shopifyGid" DROP NOT NULL;

-- AlterTable SyncJob
ALTER TABLE "SyncJob" ADD COLUMN IF NOT EXISTS "error" TEXT;
ALTER TABLE "SyncJob" ADD COLUMN IF NOT EXISTS "finishedAt" TIMESTAMP(3);
ALTER TABLE "SyncJob" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
ALTER TABLE "SyncJob" ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3);

-- AlterTable SyncLog
ALTER TABLE "SyncLog" ADD COLUMN IF NOT EXISTS "detail" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "SyncLog" ADD COLUMN IF NOT EXISTS "entity" TEXT;
ALTER TABLE "SyncLog" ADD COLUMN IF NOT EXISTS "entityId" TEXT;

-- CreateTable SyncSetting
CREATE TABLE IF NOT EXISTS "SyncSetting" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "direction" TEXT NOT NULL DEFAULT 'odoo_to_shopify',
    "schedule" TEXT NOT NULL DEFAULT 'realtime',
    "options" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SyncSetting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "TaxMapping" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "shopifyTaxName" TEXT NOT NULL,
    "odooTaxId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaxMapping_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PaymentMapping" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "gateway" TEXT NOT NULL,
    "odooJournalId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PaymentMapping_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ShippingMapping" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "shopifyShippingHandle" TEXT NOT NULL,
    "odooCarrierId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ShippingMapping_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LocationMapping" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "shopifyLocationId" TEXT NOT NULL,
    "odooWarehouseId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LocationMapping_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AuditRun" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'read_only',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "summary" JSONB NOT NULL DEFAULT '{}',
    "findings" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AuditRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SyncSetting_shopId_idx" ON "SyncSetting"("shopId");
CREATE UNIQUE INDEX IF NOT EXISTS "SyncSetting_shopId_entity_key" ON "SyncSetting"("shopId", "entity");
CREATE INDEX IF NOT EXISTS "TaxMapping_shopId_idx" ON "TaxMapping"("shopId");
CREATE UNIQUE INDEX IF NOT EXISTS "TaxMapping_shopId_shopifyTaxName_key" ON "TaxMapping"("shopId", "shopifyTaxName");
CREATE INDEX IF NOT EXISTS "PaymentMapping_shopId_idx" ON "PaymentMapping"("shopId");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentMapping_shopId_gateway_key" ON "PaymentMapping"("shopId", "gateway");
CREATE INDEX IF NOT EXISTS "ShippingMapping_shopId_idx" ON "ShippingMapping"("shopId");
CREATE UNIQUE INDEX IF NOT EXISTS "ShippingMapping_shopId_shopifyShippingHandle_key" ON "ShippingMapping"("shopId", "shopifyShippingHandle");
CREATE INDEX IF NOT EXISTS "LocationMapping_shopId_idx" ON "LocationMapping"("shopId");
CREATE UNIQUE INDEX IF NOT EXISTS "LocationMapping_shopId_shopifyLocationId_key" ON "LocationMapping"("shopId", "shopifyLocationId");
CREATE INDEX IF NOT EXISTS "AuditRun_shopId_createdAt_idx" ON "AuditRun"("shopId", "createdAt");
CREATE INDEX IF NOT EXISTS "EntityLink_shopId_entityType_status_idx" ON "EntityLink"("shopId", "entityType", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "EntityLink_shopId_entityType_shopifyId_key" ON "EntityLink"("shopId", "entityType", "shopifyId");
CREATE UNIQUE INDEX IF NOT EXISTS "SyncJob_idempotencyKey_key" ON "SyncJob"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "SyncLog_shopId_entity_idx" ON "SyncLog"("shopId", "entity");
