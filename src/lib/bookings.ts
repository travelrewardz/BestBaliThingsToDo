import type {
  Booking,
  OptionTier,
  Prisma,
  Product,
  ProductOption,
  Supplier,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  AvailabilityError,
  assertBookableWindow,
  releaseSeats,
  reserveSeats,
  tourDateKey,
} from "@/lib/availability";
import {
  commissionFor,
  couponDiscount,
  priceForDate,
  promotionDiscount,
  validateCoupon,
} from "@/lib/finance";
import { applyBps, formatMoney } from "@/lib/money";
import { sendEmail } from "@/lib/email";
import { notify, notifyRole, notifySupplier, pushRealtime } from "@/lib/notifications";
import { hashPassword, randomToken } from "@/lib/auth";
import { parseStringList } from "@/lib/tours";
import { isPerPersonType } from "@/lib/transfer-schema";
import { guestCheckoutPath } from "@/lib/guest-access";
import { logger, logError } from "@/lib/logger";
import type { SessionUser } from "@/lib/auth";

export class BookingError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.message = message;
  }
}

/**
 * Promotions are member-only: automatic promotions never apply to signed-out
 * visitors and coupon codes require a signed-in account. Guests always book
 * at list prices. Enforced in quoteBooking, so previews and real bookings
 * price identically.
 */
export function assertMemberPromotions(
  userId: string | null | undefined,
  couponCode?: string | null
): void {
  if (couponCode && !userId) {
    throw new BookingError(400, "invalid_coupon", "Sign in to use a coupon code");
  }
}

/**
 * Pay at venue: a 5% booking fee is added to the total and 10% of that
 * final total is paid online now as a deposit; the rest is paid at the venue.
 * Full payment adds nothing.
 */
export const VENUE_BOOKING_FEE_BPS = 500;
export const VENUE_DEPOSIT_BPS = 1000;

export type PaymentMethod = "FULL" | "VENUE";

export function normalisePaymentMethod(value: unknown): PaymentMethod {
  return value === "VENUE" ? "VENUE" : "FULL";
}

export type QuoteInput = {
  productId: string;
  optionId?: string | null;
  date: string;
  adults: number;
  children?: number;
  infants?: number;
  paymentMethod?: PaymentMethod | string | null;
  couponCode?: string | null;
  /** Signed-in account, resolved from the session cookie server-side (null = guest). */
  userId?: string | null;
};

export type QuoteResult = {
  price: { adult: number; child: number; infant: number };
  subtotalCents: number;
  discountCents: number;
  couponCode?: string;
  promotionId?: string;
  discountReason?: string;
  paymentMethod: PaymentMethod;
  bookingFeeCents: number;
  depositCents: number;
  totalCents: number;
  commissionRateBps: number;
  commissionCents: number;
  supplierEarningsCents: number;
  currency: string;
  totalTravelers: number;
};

type ProductOptionWithTiers = ProductOption & { tiers: OptionTier[] };

type ProductFull = Product & {
  supplier: Supplier;
  options: ProductOptionWithTiers[];
};

async function loadBookableProduct(productId: string): Promise<ProductFull> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      supplier: true,
      options: {
        include: { tiers: { orderBy: { sortOrder: "asc" } } },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  if (!product) throw new BookingError(404, "not_found", "Tour not found");
  if (product.status !== "PUBLISHED") {
    throw new BookingError(409, "unavailable", "This tour is not currently bookable");
  }
  if (product.supplier.status === "SUSPENDED" || product.supplier.status === "INACTIVE") {
    throw new BookingError(409, "unavailable", "This supplier is not accepting bookings");
  }
  return product;
}

function normaliseCounts(input: QuoteInput): {
  adults: number;
  children: number;
  infants: number;
  total: number;
} {
  const adults = Math.max(0, Math.floor(Number(input.adults) || 0));
  const children = Math.max(0, Math.floor(Number(input.children) || 0));
  const infants = Math.max(0, Math.floor(Number(input.infants) || 0));
  if (adults < 1) throw new BookingError(400, "invalid", "At least one adult is required");
  const total = adults + children + infants;
  if (total > 100) throw new BookingError(400, "invalid", "Too many travelers");
  return { adults, children, infants, total };
}

async function defaultCommissionBps(): Promise<number> {
  const s = await prisma.setting.findUnique({ where: { key: "default_commission_bps" } });
  const n = s ? parseInt(s.value, 10) : NaN;
  return Number.isFinite(n) ? n : 1500;
}

/** Computes all prices/discounts/commission without reserving anything. */
export async function quoteBooking(input: QuoteInput): Promise<QuoteResult> {
  const product = await loadBookableProduct(input.productId);
  const date = tourDateKey(input.date);
  if (Number.isNaN(date.getTime())) {
    throw new BookingError(400, "invalid", "Invalid tour date");
  }
  assertBookableWindow(product, date);

  const counts = normaliseCounts(input);
  if (product.tourType === "GROUP" && counts.total > product.maxParticipants) {
    throw new BookingError(
      400,
      "invalid",
      `This group tour accepts a maximum of ${product.maxParticipants} travelers`
    );
  }
  // The minimum is measured in adults — children and infants are added on
  // top of it, so a single parent with two kids can't stand in for a
  // two-adult minimum.
  if (counts.adults < product.minParticipants) {
    throw new BookingError(
      400,
      "invalid",
      `Minimum ${product.minParticipants} adult${
        product.minParticipants === 1 ? "" : "s"
      } required — children and infants are extra`
    );
  }

  const option = input.optionId
    ? product.options.find((o) => o.id === input.optionId && o.active)
    : undefined;
  if (input.optionId && !option) {
    throw new BookingError(400, "invalid", "Selected option is not available");
  }

  const price = await priceForDate(product, date, option, counts.total);
  const isTransfer = product.serviceKind === "TRANSFER";
  const perPerson = isTransfer ? isPerPersonType(product.transferType) : true;
  const subtotalCents = isTransfer && !perPerson
    ? price.adult
    : counts.adults * price.adult +
      counts.children * price.child +
      counts.infants * price.infant;

  // Discount: explicit coupon wins, otherwise an automatic promotion applies.
  let discountCents = 0;
  let couponCode: string | undefined;
  let promotionId: string | undefined;
  let discountReason: string | undefined;

  if (input.couponCode) {
    assertMemberPromotions(input.userId, input.couponCode);
    const coupon = await prisma.coupon.findUnique({
      where: { code: input.couponCode.trim().toUpperCase() },
    });
    const userUsage = input.userId
      ? await prisma.booking.count({
          where: {
            customerId: input.userId,
            couponCode: input.couponCode.trim().toUpperCase(),
            status: { notIn: ["CANCELLED"] },
          },
        })
      : 0;
    const check = validateCoupon(coupon, {
      subtotalCents,
      productId: product.id,
      supplierId: product.supplierId,
      userUsage,
    });
    if (!check.ok) throw new BookingError(400, "invalid_coupon", check.reason);
    discountCents = couponDiscount(check.coupon, subtotalCents);
    couponCode = check.coupon.code;
    discountReason = `Coupon ${check.coupon.code}`;
  } else if (input.userId) {
    // Automatic promotions are member-only too — guests see list prices.
    const promotions = await prisma.promotion.findMany({ where: { active: true } });
    const promo = promotionDiscount(promotions, {
      subtotalCents,
      tourDate: date,
      productId: product.id,
      supplierId: product.supplierId,
    });
    if (promo.discountCents > 0) {
      discountCents = promo.discountCents;
      promotionId = promo.promotionId;
      discountReason = "Automatic promotion applied";
    }
  }

  const paymentMethod = normalisePaymentMethod(input.paymentMethod);
  const payableCents = Math.max(0, subtotalCents - discountCents);
  const bookingFeeCents =
    paymentMethod === "VENUE" ? applyBps(payableCents, VENUE_BOOKING_FEE_BPS) : 0;
  const totalCents = payableCents + bookingFeeCents;
  const depositCents =
    paymentMethod === "VENUE" ? applyBps(totalCents, VENUE_DEPOSIT_BPS) : 0;
  const defaultBps = await defaultCommissionBps();
  const comm = commissionFor(totalCents, {
    product,
    supplier: product.supplier,
    defaultBps,
  });

  return {
    price,
    subtotalCents,
    discountCents,
    couponCode,
    promotionId,
    discountReason,
    paymentMethod,
    bookingFeeCents,
    depositCents,
    totalCents,
    commissionRateBps: comm.rateBps,
    commissionCents: comm.commissionCents,
    supplierEarningsCents: comm.supplierCents,
    currency: product.currency,
    totalTravelers: counts.total,
  };
}

/** Sequential booking reference: BTD-2026-000123 (atomic via UPDATE…RETURNING). */
export async function nextReference(
  tx: Prisma.TransactionClient | typeof prisma = prisma,
  now = new Date()
): Promise<string> {
  const year = now.getUTCFullYear();
  const key = `seq_booking_${year}`;
  // Ensure the counter row exists — but NEVER on the caller's transaction:
  // a unique-violation there aborts the whole Postgres transaction, and the
  // booking insert would then fail with "current transaction is aborted".
  await prisma.setting
    .create({
      data: { key, value: "0", group: "system", label: "Booking sequence", type: "number" },
    })
    .catch(() => undefined); // already exists
  try {
    const rows = await tx.$queryRaw<{ value: string | number }[]>`
      UPDATE "Setting" SET "value" = CAST("value" AS INTEGER) + 1
      WHERE "key" = ${key} RETURNING "value"`;
    const n = Number(rows?.[0]?.value ?? 1);
    if (Number.isFinite(n) && n > 0) {
      return `BTD-${year}-${String(n).padStart(6, "0")}`;
    }
  } catch (err) {
    logError(err, { where: "nextReference" });
    // the failed statement may have aborted a caller transaction — let it surface
    if (tx !== prisma) throw err;
  }
  // Fallback: derive from count (unique index still protects against collisions).
  const start = new Date(Date.UTC(year, 0, 1));
  const count = await tx.booking.count({ where: { createdAt: { gte: start } } });
  return `BTD-${year}-${String(count + 1).padStart(6, "0")}`;
}

export type BookingAnswerInput = {
  questionId: string;
  label: string;
  type: "READ_ONLY" | "TEXT" | "SELECT";
  value: string;
};

export type CreateBookingInput = QuoteInput & {
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  pickupLocation?: string | null;
  specialRequests?: string | null;
  answers?: BookingAnswerInput[];
  // userId comes from QuoteInput: null/undefined = guest booking.
};

/**
 * Who a booking belongs to. Signed-in users book on their own account; a
 * guest booking attaches to an existing account with the same email when one
 * exists (the confirmation goes to that address anyway), and otherwise to a
 * synthetic non-loginable user row — Booking.customerId is required by the
 * schema. customerUserId stays null for guests so an account created later
 * with that email can adopt the booking (see the register route).
 */
async function resolveBookingOwner(
  db: Prisma.TransactionClient | typeof prisma,
  input: CreateBookingInput
): Promise<{ customerId: string; customerUserId: string | null }> {
  if (input.userId) {
    return { customerId: input.userId, customerUserId: input.userId };
  }
  const email = input.customerEmail.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return { customerId: existing.id, customerUserId: null };

  const customerRole = await db.role.findUnique({
    where: { name: "customer" },
    select: { id: true },
  });
  const guest = await db.user.create({
    data: {
      // Synthetic address: the real contact email lives on the booking itself
      // (all confirmations go to Booking.customerEmail), so a guest can still
      // register their real email later without an "already exists" clash.
      email: `guest-${randomToken(16)}@guest.invalid`,
      name: input.customerName.trim(),
      phone: input.customerPhone?.trim() || null,
      passwordHash: await hashPassword(randomToken(32)),
      role: "CUSTOMER",
      roleId: customerRole?.id ?? null,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  return { customerId: guest.id, customerUserId: null };
}

/**
 * Creates a booking atomically:
 *  - validates window/capacity
 *  - reserves seats with optimistic locking (double-booking proof)
 *  - writes booking + items + commission record in one transaction
 *  - then fires notifications / emails / realtime updates
 */
export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  const quote = await quoteBooking(input);
  const product = await loadBookableProduct(input.productId);
  const date = tourDateKey(input.date);
  const counts = normaliseCounts(input);
  const option = input.optionId
    ? product.options.find((o) => o.id === input.optionId && o.active) ?? null
    : null;

  // Booking questions for the selected option: validate the customer's answers
  // against the questions as they exist now (never trust client labels).
  const questions = option
    ? await prisma.optionBookingQuestion.findMany({
        where: { optionId: option.id },
        orderBy: { sortOrder: "asc" },
      })
    : [];
  if (questions.length) {
    const supplied = new Map((input.answers ?? []).map((a) => [a.questionId, a.value.trim()]));
    const missing = questions.find(
      (q) =>
        (q.type === "TEXT" || q.type === "SELECT") && q.required && !supplied.get(q.id)
    );
    if (missing) {
      throw new BookingError(400, "invalid", `Please answer "${missing.label}" — it is required`);
    }
    // A select answer must be one of the supplier's choices (never trust the client).
    for (const q of questions) {
      if (q.type !== "SELECT") continue;
      const value = supplied.get(q.id);
      if (!value) continue;
      const choices = parseStringList(q.choices);
      if (!choices.includes(value)) {
        throw new BookingError(400, "invalid", `Please pick one of the options for "${q.label}"`);
      }
    }
  }
  // Stored answers: read-only notices always; typed/select answers only when
  // non-empty. Labels/remarks/choices are copied from the current questions
  // (snapshot).
  const answersToStore = questions
    .map((q, index) => ({
      questionId: q.id,
      label: q.label,
      type: q.type,
      value:
        q.type === "READ_ONLY"
          ? q.remark ?? ""
          : (input.answers ?? []).find((a) => a.questionId === q.id)?.value.trim() ?? "",
      sortOrder: index,
    }))
    .filter((a) => a.type === "READ_ONLY" || a.value);

  let booking: Booking;
  try {
    booking = await prisma.$transaction(
      async (tx) => {
        const owner = await resolveBookingOwner(tx, input);
        await reserveSeats(tx, product, date, counts.total);
        const reference = await nextReference(tx);
        const created = await tx.booking.create({
          data: {
            reference,
            customerId: owner.customerId,
            supplierId: product.supplierId,
            productSlug: product.slug,
            productName: product.name,
            productImage: (await tx.productMedia.findFirst({
              where: { productId: product.id },
              orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
            }))?.url ?? null,
            status: "AWAITING_PAYMENT",
            tourDate: date,
            tourTime: option?.startTime ?? null,
            pickupLocation: input.pickupLocation ?? null,
            specialRequests: input.specialRequests ?? null,
            customerName: input.customerName.trim(),
            customerEmail: input.customerEmail.trim().toLowerCase(),
            customerPhone: input.customerPhone ?? null,
            customerUserId: owner.customerUserId,
            adults: counts.adults,
            children: counts.children,
            infants: counts.infants,
            totalTravelers: counts.total,
            subtotalCents: quote.subtotalCents,
            discountCents: quote.discountCents,
            totalCents: quote.totalCents,
            paymentMethod: quote.paymentMethod,
            bookingFeeCents: quote.bookingFeeCents,
            depositCents: quote.depositCents,
            currency: quote.currency,
            couponCode: quote.couponCode ?? null,
            promotionId: quote.promotionId ?? null,
            commissionRateBps: quote.commissionRateBps,
            commissionCents: quote.commissionCents,
            supplierEarningsCents: quote.supplierEarningsCents,
            voucherCode: randomToken(8),
          },
        });
        await tx.bookingItem.create({
          data: {
            bookingId: created.id,
            productId: product.id,
            optionId: option?.id ?? null,
            itemName: product.name,
            itemSlug: product.slug,
            date,
            adults: counts.adults,
            children: counts.children,
            infants: counts.infants,
            seats: counts.total,
            unitAdultCents: quote.price.adult,
            unitChildCents: quote.price.child,
            unitInfantCents: quote.price.infant,
            lineTotalCents: quote.subtotalCents,
          },
        });
        await tx.commission.create({
          data: {
            bookingId: created.id,
            supplierId: product.supplierId,
            grossCents: quote.totalCents,
            rateBps: quote.commissionRateBps,
            platformCents: quote.commissionCents,
            supplierCents: quote.supplierEarningsCents,
            currency: quote.currency,
          },
        });
        if (answersToStore.length) {
          await tx.optionBookingAnswer.createMany({
            data: answersToStore.map((a) => ({ bookingId: created.id, ...a })),
          });
        }
        return created;
      },
      { timeout: 20_000, maxWait: 5_000 }
    );
  } catch (err) {
    if (err instanceof AvailabilityError) {
      throw new BookingError(
        409,
        err.code === "CLOSED" ? "date_closed" : "sold_out",
        err.message
      );
    }
    throw err;
  }

  // ---- post-commit side effects (never fail the booking) ----
  void sideEffectsAfterCreate(booking, product, input).catch((err) =>
    logError(err, { where: "createBooking.sideEffects", booking: booking.reference })
  );
  return booking;
}

async function sideEffectsAfterCreate(
  booking: Booking,
  product: ProductFull,
  input: CreateBookingInput
): Promise<void> {
  await prisma.product
    .update({ where: { id: product.id }, data: { bookingCount: { increment: 1 } } })
    .catch(() => undefined);
  await prisma.supplier
    .update({
      where: { id: product.supplierId },
      data: { totalBookings: { increment: 1 } },
    })
    .catch(() => undefined);

  const total = formatMoney(booking.totalCents, booking.currency);
  const earnings = formatMoney(booking.supplierEarningsCents, booking.currency);
  const dateStr = booking.tourDate.toISOString().slice(0, 10);

  await Promise.all([
    notify({
      userId: booking.customerId,
      type: "BOOKING_RECEIVED",
      title: `Booking ${booking.reference} received`,
      body: `${booking.productName} — ${dateStr}. Complete payment to confirm.`,
      link: `/account/bookings`,
    }),
    notifySupplier(product.supplierId, {
      type: "NEW_BOOKING",
      title: `New booking ${booking.reference}`,
      body: `${booking.productName} · ${dateStr} · ${booking.totalTravelers} traveler(s)`,
      link: `/supplier/bookings`,
    }),
    notifyRole("ADMIN", {
      type: "NEW_BOOKING",
      title: `New booking ${booking.reference}`,
      body: `${booking.customerName} booked ${booking.productName} (${total})`,
      link: `/admin/bookings`,
    }),
    sendEmail({
      to: booking.customerEmail,
      toUserId: booking.customerId,
      template: "bookingConfirmation",
      vars: {
        reference: booking.reference,
        customerName: booking.customerName,
        productName: booking.productName,
        tourDate: dateStr,
        tourTime: booking.tourTime,
        travelers: String(booking.totalTravelers),
        pickupLocation: booking.pickupLocation,
        supplierName: product.supplier.companyName,
        total,
        status: "Awaiting payment",
        // Guests have no account page, so point them at their tokenised checkout.
        bookingPath: input.userId ? "/account/bookings" : guestCheckoutPath(booking.id),
        cancellationPolicy:
          product.cancellationPolicy ||
          (product.freeCancellation
            ? "Free cancellation up to 24 hours before the tour"
            : "See tour terms"),
      },
    }),
    sendEmail({
      to: product.supplier.email,
      template: "supplierBookingNotification",
      vars: {
        reference: booking.reference,
        productName: booking.productName,
        tourDate: dateStr,
        tourTime: booking.tourTime,
        travelers: String(booking.totalTravelers),
        pickupLocation: booking.pickupLocation,
        customerName: booking.customerName,
        specialRequests: booking.specialRequests,
        supplierEarnings: earnings,
        status: "Awaiting payment",
      },
    }),
  ]);

  pushRealtime({ admin: true, supplierId: product.supplierId }, "booking:new", {
    reference: booking.reference,
    productName: booking.productName,
    tourDate: dateStr,
    totalCents: booking.totalCents,
    status: booking.status,
  });

  await prisma.analyticsEvent
    .create({
      data: {
        name: "add_to_booking",
        path: `/trip/${product.slug}`,
        userId: input.userId,
        valueCents: booking.totalCents,
        meta: JSON.stringify({ reference: booking.reference, productId: product.id }),
      },
    })
    .catch(() => undefined);
}

/** Marks a payment as succeeded → PAID/CONFIRMED, notifies everyone. */
export async function markBookingPaid(
  bookingId: string,
  opts: {
    provider: string;
    externalId?: string | null;
    amountCents: number;
    meta?: unknown;
  }
): Promise<Booking> {
  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { supplier: true, items: true },
  });
  if (!existing) throw new BookingError(404, "not_found", "Booking not found");
  if (["PAID", "CONFIRMED", "COMPLETED", "SUPPLIER_CONFIRMATION_REQUIRED"].includes(existing.status)) {
    return existing; // idempotent
  }
  // A pay-at-venue booking pays only the deposit online; the balance is due
  // at the venue, so the booking is held rather than marked fully paid.
  const depositOnly =
    existing.paymentMethod === "VENUE" &&
    existing.depositCents > 0 &&
    opts.amountCents < existing.totalCents;

  const product = await prisma.product.findUnique({
    where: { id: existing.items[0]?.productId ?? "" },
  });

  const booking = await prisma.$transaction(async (tx) => {
    const b = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: depositOnly ? "SUPPLIER_CONFIRMATION_REQUIRED" : "PAID",
        confirmedAt: new Date(),
      },
    });
    await tx.payment.create({
      data: {
        bookingId,
        provider: opts.provider,
        status: "SUCCEEDED",
        amountCents: opts.amountCents,
        currency: b.currency,
        externalId: opts.externalId ?? null,
        meta: opts.meta ? JSON.stringify(opts.meta).slice(0, 4000) : null,
        paidAt: new Date(),
      },
    });
    if (depositOnly) return b;
    if (product?.instantConfirm) {
      return tx.booking.update({ where: { id: bookingId }, data: { status: "CONFIRMED" } });
    }
    return tx.booking.update({
      where: { id: bookingId },
      data: { status: "SUPPLIER_CONFIRMATION_REQUIRED" },
    });
  });

  const total = formatMoney(booking.totalCents, booking.currency);
  const dateStr = booking.tourDate.toISOString().slice(0, 10);

  await Promise.all([
    notify({
      userId: booking.customerId,
      type: "PAYMENT_RECEIVED",
      title: `Payment received — ${booking.reference}`,
      body: `${booking.productName} is confirmed for ${dateStr}.`,
      link: `/account/bookings`,
    }),
    notifySupplier(booking.supplierId, {
      type: "BOOKING_CONFIRMED",
      title: `Payment received — ${booking.reference}`,
      body: `${booking.customerName} paid ${total}`,
      link: `/supplier/bookings`,
    }),
    notifyRole("ADMIN", {
      type: "PAYMENT_RECEIVED",
      title: `Payment ${booking.reference}`,
      body: `${total} received from ${booking.customerName}`,
      link: `/admin/bookings`,
    }),
    sendEmail({
      to: booking.customerEmail,
      toUserId: booking.customerId,
      template: "paymentConfirmation",
      vars: {
        reference: booking.reference,
        customerName: booking.customerName,
        productName: booking.productName,
        tourDate: dateStr,
        total,
        provider: opts.provider.replace("_", " "),
        bookingPath: booking.customerUserId
          ? "/account/bookings"
          : guestCheckoutPath(booking.id),
      },
    }),
    sendEmail({
      to: booking.customerEmail,
      toUserId: booking.customerId,
      template: "bookingConfirmation",
      vars: {
        reference: booking.reference,
        customerName: booking.customerName,
        productName: booking.productName,
        tourDate: dateStr,
        tourTime: booking.tourTime,
        travelers: String(booking.totalTravelers),
        pickupLocation: booking.pickupLocation,
        supplierName: existing.supplier.companyName,
        total,
        status: booking.status === "CONFIRMED" ? "Confirmed" : "Awaiting supplier confirmation",
        bookingPath: booking.customerUserId
          ? "/account/bookings"
          : guestCheckoutPath(booking.id),
        cancellationPolicy: product?.cancellationPolicy || "See tour terms",
      },
    }),
  ]);

  pushRealtime(
    { admin: true, supplierId: booking.supplierId, userId: booking.customerId },
    "booking:paid",
    { reference: booking.reference, status: booking.status }
  );

  await prisma.analyticsEvent
    .create({
      data: {
        name: "purchase",
        path: `/checkout`,
        userId: booking.customerId,
        valueCents: booking.totalCents,
        meta: JSON.stringify({ reference: booking.reference }),
      },
    })
    .catch(() => undefined);

  return booking;
}

/** Cancels a booking and releases its seats (idempotent). */
export async function cancelBooking(
  bookingId: string,
  actor: { user: SessionUser; reason?: string }
): Promise<Booking> {
  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { items: true, supplier: true, payments: true },
  });
  if (!existing) throw new BookingError(404, "not_found", "Booking not found");

  const cancellable = ["PENDING", "AWAITING_PAYMENT", "PAID", "CONFIRMED", "SUPPLIER_CONFIRMATION_REQUIRED"];
  if (!cancellable.includes(existing.status)) {
    throw new BookingError(
      409,
      "not_cancellable",
      `A booking with status ${existing.status} cannot be cancelled`
    );
  }

  const wasPaid = existing.payments.some((p) => p.status === "SUCCEEDED");

  const booking = await prisma.$transaction(async (tx) => {
    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: wasPaid ? "REFUND_REQUESTED" : "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: actor.reason ?? null,
      },
    });
    for (const item of existing.items) {
      await releaseSeats(tx, item.productId, tourDateKey(item.date), item.seats);
    }
    if (wasPaid) {
      await tx.refund.upsert({
        where: { bookingId },
        create: {
          bookingId,
          amountCents: existing.totalCents,
          reason: actor.reason ?? null,
          status: "REQUESTED",
          requestedBy: actor.user.id,
        },
        update: { status: "REQUESTED", reason: actor.reason ?? null },
      });
    }
    return updated;
  });

  const dateStr = booking.tourDate.toISOString().slice(0, 10);
  await Promise.all([
    notify({
      userId: booking.customerId,
      type: "BOOKING_CANCELLED",
      title: `Booking ${booking.reference} cancelled`,
      body: wasPaid ? "A refund request has been created." : "No payment was captured.",
      link: `/account/bookings`,
    }),
    notifySupplier(booking.supplierId, {
      type: "BOOKING_CANCELLED",
      title: `Cancelled: ${booking.reference}`,
      body: `${booking.productName} · ${dateStr} — seats released`,
      link: `/supplier/bookings`,
    }),
    notifyRole("ADMIN", {
      type: "BOOKING_CANCELLED",
      title: `Cancelled: ${booking.reference}`,
      body: `by ${actor.user.name}${wasPaid ? " — refund requested" : ""}`,
      link: `/admin/bookings`,
    }),
    sendEmail({
      to: booking.customerEmail,
      toUserId: booking.customerId,
      template: "bookingCancelledCustomer",
      vars: {
        reference: booking.reference,
        customerName: booking.customerName,
        productName: booking.productName,
        tourDate: dateStr,
        refundNote: wasPaid ? "Your refund is being processed." : "",
      },
    }),
    sendEmail({
      to: existing.supplier.email,
      template: "bookingCancelledSupplier",
      vars: { reference: booking.reference, productName: booking.productName, tourDate: dateStr },
    }),
    prisma.analyticsEvent
      .create({
        data: {
          name: "cancellation",
          path: `/account/bookings`,
          userId: actor.user.id,
          meta: JSON.stringify({ reference: booking.reference }),
        },
      })
      .catch(() => undefined),
  ]);

  pushRealtime(
    { admin: true, supplierId: booking.supplierId, userId: booking.customerId },
    "booking:cancelled",
    { reference: booking.reference }
  );

  logger.info("booking cancelled", { reference: booking.reference, by: actor.user.id });
  return booking;
}

/** Supplier/admin status transitions (confirm, complete, no-show). */
export async function setBookingStatus(
  bookingId: string,
  status: string,
  actor: SessionUser
): Promise<Booking> {
  const allowed: Record<string, string[]> = {
    CONFIRMED: ["SUPPLIER_CONFIRMATION_REQUIRED", "PAID"],
    COMPLETED: ["CONFIRMED", "SUPPLIER_CONFIRMATION_REQUIRED", "PAID"],
    NO_SHOW: ["CONFIRMED", "SUPPLIER_CONFIRMATION_REQUIRED"],
  };
  const current = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { supplier: true },
  });
  if (!current) throw new BookingError(404, "not_found", "Booking not found");
  if (!allowed[status]?.includes(current.status)) {
    throw new BookingError(
      409,
      "invalid_transition",
      `Cannot move booking from ${current.status} to ${status}`
    );
  }
  const booking = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status,
      confirmedAt: status === "CONFIRMED" ? new Date() : current.confirmedAt,
      completedAt: status === "COMPLETED" ? new Date() : current.completedAt,
    },
  });

  await notify({
    userId: booking.customerId,
    type: status === "COMPLETED" ? "REVIEW_REMINDER" : "BOOKING_CONFIRMED",
    title:
      status === "COMPLETED"
        ? `How was ${booking.productName}?`
        : `Booking ${booking.reference} confirmed`,
    body: status === "COMPLETED" ? "Share your experience — leave a review." : undefined,
    link: status === "COMPLETED" ? `/account/reviews` : `/account/bookings`,
  });

  if (status === "COMPLETED") {
    await sendEmail({
      to: booking.customerEmail,
      toUserId: booking.customerId,
      template: "reviewRequest",
      vars: { customerName: booking.customerName, productName: booking.productName, reference: booking.reference },
    });
  }

  pushRealtime(
    { admin: true, supplierId: booking.supplierId, userId: booking.customerId },
    "booking:status",
    { reference: booking.reference, status, by: actor.id }
  );
  return booking;
}

/** Debug/quote helper for checkout display. */
export function money(cents: number, currency = "USD"): string {
  return formatMoney(cents, currency);
}

export { applyBps };
