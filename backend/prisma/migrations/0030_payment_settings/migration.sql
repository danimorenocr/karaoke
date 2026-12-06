-- Datos de pago editables por el super admin (una sola fila)
CREATE TABLE "PaymentSettings" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "holder" TEXT NOT NULL DEFAULT '',
    "methods" JSONB NOT NULL DEFAULT '[]',
    "qrImage" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentSettings_pkey" PRIMARY KEY ("id")
);
