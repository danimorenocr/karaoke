-- Descarga en la nube (servicio en Cloudflare con R2) de videos que YouTube no deja incrustar
ALTER TABLE "Business" ADD COLUMN "cloudDownload" BOOLEAN NOT NULL DEFAULT true;
