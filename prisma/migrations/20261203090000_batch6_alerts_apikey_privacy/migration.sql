-- Batch 6 hardening: Phase 9 alerts, Phase 10 public API keys, Phase 11 privacy tracking.
-- Expand-only (no drops, no NOT NULL without default; §22.8 expand-contract).

CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "shopId" TEXT,
    "channel" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "rules" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Alert_shopId_idx" ON "Alert"("shopId");
CREATE INDEX "Alert_shopId_enabled_idx" ON "Alert"("shopId", "enabled");

CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL DEFAULT '',
    "scopes" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
CREATE INDEX "ApiKey_shopId_idx" ON "ApiKey"("shopId");
CREATE INDEX "ApiKey_shopId_enabled_idx" ON "ApiKey"("shopId", "enabled");

CREATE TABLE "PrivacyRequest" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "customerId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'received',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PrivacyRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PrivacyRequest_shopId_topic_idx" ON "PrivacyRequest"("shopId", "topic");
CREATE INDEX "PrivacyRequest_shopId_createdAt_idx" ON "PrivacyRequest"("shopId", "createdAt");
