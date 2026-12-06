-- A "main destination" is now simply a destination that other destinations
-- point at through "parentId"; a destination with a parent is a sub
-- destination (hidden from the public site, used in the supplier transfers).
-- Rows created with the old "root group" flag become sub destinations of the
-- main destination they were made for, so they never surface as empty public
-- destination pages.
UPDATE "Destination"
SET "parentId" = (
  SELECT "main"."id"
  FROM "Destination" AS "main"
  WHERE "main"."name" = 'Kuta & Legian' AND "main"."isGroup" = false
  LIMIT 1
)
WHERE "isGroup" = true AND "parentId" IS NULL;

ALTER TABLE "Destination" DROP COLUMN "isGroup";
