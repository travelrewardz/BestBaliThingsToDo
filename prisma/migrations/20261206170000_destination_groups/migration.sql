-- Root destinations: a name-only group used to organise sub-destinations in the
-- supplier transfer form. Group destinations are hidden from the storefront.
ALTER TABLE "Destination" ADD COLUMN IF NOT EXISTS "isGroup" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Destination" ADD COLUMN IF NOT EXISTS "parentId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Destination_parentId_fkey') THEN
    ALTER TABLE "Destination"
      ADD CONSTRAINT "Destination_parentId_fkey"
      FOREIGN KEY ("parentId") REFERENCES "Destination"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Destination_parentId_idx" ON "Destination"("parentId");
