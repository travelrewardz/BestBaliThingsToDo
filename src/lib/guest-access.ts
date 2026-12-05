import { signValue, verifySignedValue } from "@/lib/auth";

/**
 * Guests book without an account, so they have no session to unlock their
 * checkout. Instead the booking API hands back a signed capability token that
 * names the booking; checkout, payment and confirmation accept it for
 * bookings that were never claimed by an account.
 *
 * The token expires after 30 days and cannot be forged or reused for another
 * booking.
 */
const GUEST_ACCESS_TTL_MINUTES = 60 * 24 * 30;

export function guestAccessToken(bookingId: string): string {
  return signValue(bookingId, GUEST_ACCESS_TTL_MINUTES);
}

export function hasGuestAccess(bookingId: string, token?: string | null): boolean {
  if (!token) return false;
  return verifySignedValue(token) === bookingId;
}

/** Checkout URL that lets a guest pay without signing in. */
export function guestCheckoutPath(bookingId: string): string {
  return `/checkout/${encodeURIComponent(bookingId)}?access=${encodeURIComponent(
    guestAccessToken(bookingId)
  )}`;
}
