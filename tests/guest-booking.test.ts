import { describe, expect, it } from "vitest";
import { assertMemberPromotions, BookingError } from "@/lib/bookings";
import { guestAccessToken, guestCheckoutPath, hasGuestAccess } from "@/lib/guest-access";

describe("member-only promotions", () => {
  it("rejects coupon codes for signed-out guests", () => {
    let caught: unknown;
    try {
      assertMemberPromotions(null, "BALI10");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(BookingError);
    expect(caught).toMatchObject({ status: 400, code: "invalid_coupon" });
    expect((caught as Error).message).toMatch(/sign in/i);
  });

  it("treats a missing userId (undefined) as a guest too", () => {
    expect(() => assertMemberPromotions(undefined, "SAVE10")).toThrow(BookingError);
  });

  it("allows coupons for signed-in members", () => {
    expect(() => assertMemberPromotions("user_1", "BALI10")).not.toThrow();
  });

  it("lets guests and members quote without a coupon", () => {
    expect(() => assertMemberPromotions(null, null)).not.toThrow();
    expect(() => assertMemberPromotions(null, "")).not.toThrow();
    expect(() => assertMemberPromotions("user_1", null)).not.toThrow();
  });
});

describe("guest checkout access", () => {
  it("unlocks only the booking the token was issued for", () => {
    const token = guestAccessToken("booking_1");
    expect(hasGuestAccess("booking_1", token)).toBe(true);
    expect(hasGuestAccess("booking_2", token)).toBe(false);
  });

  it("rejects missing, malformed or tampered tokens", () => {
    expect(hasGuestAccess("booking_1", null)).toBe(false);
    expect(hasGuestAccess("booking_1", "")).toBe(false);
    expect(hasGuestAccess("booking_1", "not-a-token")).toBe(false);
    expect(hasGuestAccess("booking_1", `${guestAccessToken("booking_1")}x`)).toBe(false);
  });

  it("builds a checkout link carrying a working token", () => {
    const path = guestCheckoutPath("booking_1");
    expect(path.startsWith("/checkout/booking_1?access=")).toBe(true);
    const access = new URLSearchParams(path.split("?")[1]).get("access");
    expect(hasGuestAccess("booking_1", access)).toBe(true);
  });
});
