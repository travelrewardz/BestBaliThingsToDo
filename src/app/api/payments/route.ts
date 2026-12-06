import { handle, jsonOk, ApiError, parseJson } from "@/lib/api";
import { canAny, resolveUserFromToken, tokenFromRequest } from "@/lib/auth";
import { hasGuestAccess } from "@/lib/guest-access";
import { prisma } from "@/lib/prisma";
import { startPayment, availableProviders, type ProviderId } from "@/lib/payments";
import { BookingError } from "@/lib/bookings";
import { z } from "zod";

const schema = z.object({
  bookingId: z.string().min(1),
  provider: z.enum(["STRIPE", "BANK_TRANSFER", "ONSITE", "TEST_CARD", "PAYPAL", "MIDTRANS", "XENDIT"]),
  // Signed guest capability from the checkout link (guests have no session).
  access: z.string().max(300).nullish(),
});

/** GET /api/payments — providers enabled for this environment. */
export async function GET(req: Request) {
  return handle(req, async () => {
    return jsonOk({ providers: availableProviders() });
  });
}

/** POST /api/payments — start a payment for a booking the user owns. */
export async function POST(req: Request) {
  return handle(req, async (req) => {
    const user = await resolveUserFromToken(tokenFromRequest(req));
    const body = await parseJson(req, schema);

    const booking = await prisma.booking.findUnique({ where: { id: body.bookingId } });
    if (!booking) throw new ApiError(404, "Booking not found", "not_found");

    if (user?.role === "CUSTOMER") {
      if (!(await canAny(user, ["customer.booking.create"]))) {
        throw new ApiError(403, "Missing permission", "forbidden");
      }
      if (booking.customerId !== user.id) {
        throw new ApiError(403, "This booking belongs to another account", "forbidden");
      }
    } else if (user?.role === "ADMIN") {
      if (!(await canAny(user, ["customer.booking.create"]))) {
        throw new ApiError(403, "Missing permission", "forbidden");
      }
    } else {
      // Guests — and staff who booked through the guest flow — pay through the
      // signed link issued with the booking, only while no account has claimed it.
      if (booking.customerUserId) {
        throw new ApiError(401, "Sign in to pay for this booking", "unauthenticated");
      }
      if (!hasGuestAccess(booking.id, body.access)) {
        throw new ApiError(401, "Authentication required", "unauthenticated");
      }
    }

    try {
      const quote = await startPayment(booking.id, body.provider as ProviderId);
      return jsonOk(quote);
    } catch (err) {
      if (err instanceof BookingError) throw new ApiError(err.status, err.message, err.code);
      throw err;
    }
  });
}
