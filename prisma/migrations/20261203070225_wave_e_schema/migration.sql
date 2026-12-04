-- CreateTable
CREATE TABLE "JournalMapping" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "gateway" TEXT NOT NULL,
    "odooJournalId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JournalMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricelistMapping" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "marketOrCatalog" TEXT NOT NULL,
    "odooPricelistId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricelistMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RuleSet" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "definition" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RuleSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchCandidate" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "shopifyId" TEXT NOT NULL,
    "odooId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConflictRecord" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityLinkId" TEXT,
    "field" TEXT NOT NULL,
    "shopifyValue" JSONB,
    "odooValue" JSONB,
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConflictRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "range" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "progress" JSONB NOT NULL DEFAULT '{}',
    "cursor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JournalMapping_shopId_idx" ON "JournalMapping"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalMapping_shopId_gateway_key" ON "JournalMapping"("shopId", "gateway");

-- CreateIndex
CREATE INDEX "PricelistMapping_shopId_idx" ON "PricelistMapping"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "PricelistMapping_shopId_marketOrCatalog_key" ON "PricelistMapping"("shopId", "marketOrCatalog");

-- CreateIndex
CREATE INDEX "RuleSet_shopId_entity_enabled_idx" ON "RuleSet"("shopId", "entity", "enabled");

-- CreateIndex
CREATE INDEX "MatchCandidate_shopId_entity_status_idx" ON "MatchCandidate"("shopId", "entity", "status");

-- CreateIndex
CREATE INDEX "ConflictRecord_shopId_entity_idx" ON "ConflictRecord"("shopId", "entity");

-- CreateIndex
CREATE INDEX "ImportRun_shopId_entity_status_idx" ON "ImportRun"("shopId", "entity", "status");
