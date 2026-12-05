-- Payment method chosen on the booking page:
--   FULL  = the whole total is paid online, no booking fee.
--   VENUE = a 10% deposit is paid online now, a 5% booking fee is added
--           to the total and the balance is paid at the venue.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT NOT NULL DEFAULT 'FULL';
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "bookingFeeCents" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "depositCents" DOUBLE PRECISION NOT NULL DEFAULT 0;
