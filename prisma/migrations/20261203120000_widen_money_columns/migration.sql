-- Money amounts are integer cents in 32-bit INTEGER columns, which caps a price
-- at 2,147,483,647 cents (~21,474,836 currency units). Bali multi-day tours
-- priced in IDR routinely exceed that (IDR 24,750,000 = 2,475,000,000 cents),
-- so every money column becomes 64-bit DOUBLE PRECISION. Whole cents are exact
-- in a double (up to 2^53), so existing values are preserved unchanged.

ALTER TABLE "Supplier"
  ALTER COLUMN "totalRevenueCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Product"
  ALTER COLUMN "priceAdultCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "priceChildCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "priceInfantCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "privateGroupCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "singleTravelerCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "supplierCostCents" TYPE DOUBLE PRECISION;

ALTER TABLE "ProductOption"
  ALTER COLUMN "priceAdultCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "priceChildCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "priceInfantCents" TYPE DOUBLE PRECISION;

ALTER TABLE "OptionTier"
  ALTER COLUMN "priceCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Booking"
  ALTER COLUMN "subtotalCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "discountCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "totalCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "commissionCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "supplierEarningsCents" TYPE DOUBLE PRECISION;

ALTER TABLE "BookingItem"
  ALTER COLUMN "unitAdultCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "unitChildCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "unitInfantCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "lineTotalCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Payment"
  ALTER COLUMN "amountCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Refund"
  ALTER COLUMN "amountCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Commission"
  ALTER COLUMN "grossCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "platformCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "supplierCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Payout"
  ALTER COLUMN "amountCents" TYPE DOUBLE PRECISION;

ALTER TABLE "PayoutItem"
  ALTER COLUMN "grossCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "supplierCents" TYPE DOUBLE PRECISION;

ALTER TABLE "Coupon"
  ALTER COLUMN "minBookingCents" TYPE DOUBLE PRECISION,
  ALTER COLUMN "maxDiscountCents" TYPE DOUBLE PRECISION;

ALTER TABLE "AnalyticsEvent"
  ALTER COLUMN "valueCents" TYPE DOUBLE PRECISION;
