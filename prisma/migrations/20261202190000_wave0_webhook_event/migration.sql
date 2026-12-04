-- Wave 0 R4: Postgres webhook dedupe + raw sink.
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "scopedDedupeKey" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "webhookId" TEXT NOT NULL,
    "rawBody" TEXT NOT NULL DEFAULT '',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WebhookEvent_scopedDedupeKey_key" ON "WebhookEvent"("scopedDedupeKey");

CREATE INDEX "WebhookEvent_shopId_idx" ON "WebhookEvent"("shopId");

CREATE INDEX "WebhookEvent_shopId_topic_idx" ON "WebhookEvent"("shopId", "topic");
