-- Store multiple transfer routes per transfer service as JSON.
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "transferRoutes" TEXT NOT NULL DEFAULT '[]';
