-- Ensure all standard header menu items exist (idempotent by url)
INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_tours', 'HEADER', 'Tours', '/tours', 1, true
WHERE NOT EXISTS (SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/tours');

INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_activities', 'HEADER', 'Activities', '/bali-activities', 2, true
WHERE NOT EXISTS (SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/bali-activities');

INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_package', 'HEADER', 'Package', '/bali-package-tours', 3, true
WHERE NOT EXISTS (SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/bali-package-tours');

INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_boat_transfer', 'HEADER', 'Boat & Transfer', '/bali-transfer-services', 4, true
WHERE NOT EXISTS (SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/bali-transfer-services');

INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_destination', 'HEADER', 'Destination', '/bali-tour-destination', 5, true
WHERE NOT EXISTS (SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/bali-tour-destination');

INSERT INTO "Menu" ("id", "location", "title", "url", "sortOrder", "active")
SELECT 'menu_header_deals', 'HEADER', 'Deals', '/bali-deals-coupon', 6, true
WHERE NOT EXISTS (SELECT 1 FROM "Menu" WHERE "location" = 'HEADER' AND "url" = '/bali-deals-coupon');
