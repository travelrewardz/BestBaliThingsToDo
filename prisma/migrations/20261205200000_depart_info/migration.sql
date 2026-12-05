-- Add departInfo column to Product table for transfer departure details:
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "departInfo" TEXT;
