import { describe, expect, it } from "vitest";
import { MAX_MONEY_CENTS, tourSchema } from "@/lib/tour-schema";

const multiday = {
  name: "Bali 8 Days Roundtrip Adventure",
  shortDescription: "Eight days across Bali's nature wonders and culture heritage.",
  description: "A full eight-day roundtrip adventure through Bali's nature wonders and culture heritage.",
  durationHours: 192,
  tourType: "PRIVATE" as const,
  minParticipants: 1,
  maxParticipants: 10,
  difficulty: "EASY" as const,
  currency: "IDR",
  priceAdultCents: 2_475_000_000, // IDR 24,750,000 per adult
  defaultCapacity: 20,
  bookingCutoffHours: 12,
  maxAdvanceDays: 180,
};

describe("tourSchema pricing", () => {
  it("accepts an IDR price above the old 32-bit cent limit", () => {
    const parsed = tourSchema.safeParse(multiday);
    expect(parsed.success).toBe(true);
  });

  it("still rejects absurd amounts", () => {
    const parsed = tourSchema.safeParse({
      ...multiday,
      priceAdultCents: MAX_MONEY_CENTS + 1,
    });
    expect(parsed.success).toBe(false);
  });
});
