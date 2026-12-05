import { z } from "zod";
import { MAX_MONEY_CENTS } from "@/lib/tour-schema";

/**
 * Validation for supplier-transfer services: a Product with serviceKind
 * "TRANSFER" that runs between two destinations (taxi, shuttle, private car).
 * Kept free of Prisma imports so the client form can share the constants.
 */

export const TRANSFER_TYPES = [
  { value: "TAXI", label: "Taxi / airport taxi" },
  { value: "PRIVATE_CAR", label: "Private car with driver" },
  { value: "SHUTTLE", label: "Shared shuttle" },
  { value: "MINIBUS", label: "Minibus / van" },
  { value: "BOAT", label: "Boat / fast boat" },
] as const;

export type TransferType = (typeof TRANSFER_TYPES)[number]["value"];

export function transferTypeLabel(value?: string | null): string {
  return TRANSFER_TYPES.find((t) => t.value === value)?.label ?? "Transfer";
}

const money = z.number().int().min(0).max(MAX_MONEY_CENTS);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const transferSchema = z
  .object({
    name: z.string().trim().min(3).max(160),
    slug: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((v) => (v ? v : undefined)),
    /** Card / SEO blurb, e.g. "Private airport transfer to Ubud, meet & greet". */
    shortDescription: z.string().trim().min(10).max(300),
    description: z.string().trim().min(20).max(20000),
    fromDestinationId: z.string().trim().min(1).max(40),
    toDestinationId: z.string().trim().min(1).max(40),
    transferType: z.enum(["TAXI", "PRIVATE_CAR", "SHUTTLE", "MINIBUS", "BOAT"]),
    vehicle: optionalText(120),
    durationMinutes: z.number().int().min(5).max(1440),
    currency: z
      .string()
      .trim()
      .length(3)
      .transform((v) => v.toUpperCase()),
    /** Price per vehicle (the usual way transfers are sold). */
    priceAdultCents: money,
    priceChildCents: money.default(0),
    tiers: z.array(
      z.object({
        priceCents: money.optional(),
        vehicleType: z.string(),
        passengersWithLuggage: z.number().int().min(1).max(60).optional(),
        passengersNoLuggage: z.number().int().min(1).max(60).optional(),
      })
    ).max(5).default([]),
        meetingPoint: optionalText(200),
    pickupInfo: optionalText(500),
    departInfo: optionalText(200),
    instantConfirm: z.boolean().default(true),
    freeCancellation: z.boolean().default(true),
    media: z
      .array(
        z.object({
          url: z.string().trim().min(1).max(500),
          alt: optionalText(160),
        })
      )
      .max(6)
      .default([]),
    /** true = submit for admin review instead of saving as a draft. */
    submit: z.boolean().default(false),
  })
  

export type TransferInput = z.infer<typeof transferSchema>;
