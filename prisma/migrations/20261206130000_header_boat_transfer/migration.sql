-- Add "Boat & Transfer" to header menu if not present
INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_boat_transfer', 'HEADER', 'Boat & Transfer', '/bali-transfer-services', 4, true
WHERE NOT EXISTS (
  SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/bali-transfer-services'
);
