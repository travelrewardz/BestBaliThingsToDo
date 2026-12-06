-- Destination hero/body content fields for admin-managed landing copy.
ALTER TABLE "Destination" ADD COLUMN IF NOT EXISTS "ctaText" TEXT;
ALTER TABLE "Destination" ADD COLUMN IF NOT EXISTS "ctaDescription" TEXT;
ALTER TABLE "Destination" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "Destination" ADD COLUMN IF NOT EXISTS "highlights" TEXT NOT NULL DEFAULT '[]';
