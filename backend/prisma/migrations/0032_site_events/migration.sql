-- Visitas a la landing y clics en "prueba gratis" (analitica anonima del super admin)
CREATE TABLE "SiteEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "visitorId" TEXT,
    "page" TEXT,
    "source" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SiteEvent_occurredAt_idx" ON "SiteEvent"("occurredAt");
CREATE INDEX "SiteEvent_visitorId_type_occurredAt_idx" ON "SiteEvent"("visitorId", "type", "occurredAt");
