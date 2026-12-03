-- Transfer services: a Product can be a destination-to-destination ride
-- (taxi, shuttle, private car) instead of a tour.
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "serviceKind" TEXT NOT NULL DEFAULT 'TOUR';
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "transferFromId" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "transferToId" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "transferType" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "vehicle" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_transferFromId_fkey') THEN
    ALTER TABLE "Product"
      ADD CONSTRAINT "Product_transferFromId_fkey"
      FOREIGN KEY ("transferFromId") REFERENCES "Destination"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_transferToId_fkey') THEN
    ALTER TABLE "Product"
      ADD CONSTRAINT "Product_transferToId_fkey"
      FOREIGN KEY ("transferToId") REFERENCES "Destination"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Product_serviceKind_idx" ON "Product"("serviceKind");
