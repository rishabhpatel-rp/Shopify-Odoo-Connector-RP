-- Phase 3 sync engine core (expand-only). OdooConnection + SyncJob + EntityLink + SyncLog.

CREATE TYPE "SyncJobSource" AS ENUM ('webhook', 'reconciliation', 'manual', 'schedule');
CREATE TYPE "SyncLogLevel" AS ENUM ('debug', 'info', 'warn', 'error');

-- Phase 2 model (schema existed; first migration in deploy chain).
CREATE TABLE IF NOT EXISTS "OdooConnection" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "db" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "apiKeyEnc" TEXT NOT NULL,
    "version" TEXT,
    "major" INTEGER,
    "edition" TEXT,
    "adapter" TEXT,
    "capabilities" JSONB NOT NULL DEFAULT '{}',
    "hosting" TEXT,
    "companyId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'unconfigured',
    "lastCheckedAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "lastErrorMessage" TEXT,
    "bridgeSecretEnc" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OdooConnection_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "OdooConnection_shopId_idx" ON "OdooConnection"("shopId");
CREATE UNIQUE INDEX IF NOT EXISTS "OdooConnection_shopId_url_db_key" ON "OdooConnection"("shopId", "url", "db");

CREATE TABLE "SyncJob" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "source" "SyncJobSource" NOT NULL DEFAULT 'webhook',
    "lastError" TEXT,
    "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SyncJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SyncJob_shopId_entityType_status_idx" ON "SyncJob"("shopId", "entityType", "status");
CREATE INDEX "SyncJob_shopId_createdAt_idx" ON "SyncJob"("shopId", "createdAt");
CREATE INDEX "SyncJob_shopId_runAfter_idx" ON "SyncJob"("shopId", "runAfter");

CREATE TABLE "EntityLink" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "shopifyGid" TEXT NOT NULL,
    "odooModel" TEXT NOT NULL,
    "odooId" TEXT NOT NULL,
    "hashShopify" TEXT,
    "hashOdoo" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastWrittenBy" TEXT,
    CONSTRAINT "EntityLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EntityLink_shopId_entityType_shopifyGid_key" ON "EntityLink"("shopId", "entityType", "shopifyGid");
CREATE UNIQUE INDEX "EntityLink_shopId_entityType_odooModel_odooId_key" ON "EntityLink"("shopId", "entityType", "odooModel", "odooId");
CREATE INDEX "EntityLink_shopId_entityType_idx" ON "EntityLink"("shopId", "entityType");

CREATE TABLE "SyncLog" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "jobId" TEXT,
    "level" "SyncLogLevel" NOT NULL DEFAULT 'info',
    "code" TEXT,
    "message" TEXT NOT NULL,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SyncLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SyncLog_shopId_createdAt_idx" ON "SyncLog"("shopId", "createdAt");
CREATE INDEX "SyncLog_jobId_idx" ON "SyncLog"("jobId");
ALTER TABLE "SyncLog" ADD CONSTRAINT "SyncLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "SyncJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;