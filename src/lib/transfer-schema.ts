import { z } from "zod";
import { MAX_MONEY_CENTS } from "@/lib/tour-schema";

export const TRANSFER_TYPES = [
  { value: "TAXI", label: "Taxi / airport taxi" },
  { value: "PRIVATE_CAR", label: "Private car with driver" },
  { value: "SHUTTLE", label: "Shared shuttle" },
  { value: "BOAT", label: "Boat / fast boat" },
] as const;

export type TransferType = (typeof TRANSFER_TYPES)[number]["value"];

export function transferTypeLabel(value?: string | null): string {
  return TRANSFER_TYPES.find((t) => t.value === value)?.label ?? "Transfer";
}

/** Whether this service type is priced per person rather than per vehicle. */
export function isPerPersonType(value?: string | null): boolean {
  return value === "SHUTTLE" || value === "BOAT";
}

const money = z.number().int().min(0).max(MAX_MONEY_CENTS);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const transferRouteTierSchema = z.object({
  id: z.string().optional(),
  vehicleType: z.string().trim().max(120).default(""),
  passengersWithLuggage: z.number().int().min(1).max(60).default(1),
  passengersNoLuggage: z.number().int().min(1).max(60).default(1),
  priceCents: money.default(0),
});

export const transferRouteSchema = z.object({
  id: z.string().optional(),
  fromDestinationId: z.string().trim().min(1).max(40),
  toDestinationId: z.string().trim().min(1).max(40),
  // Where the transfer departs from (free text, e.g. a terminal or lobby).
  departPoint: optionalText(200),
  // Multiple departure times (comma/newline split happens in the form).
  departTimes: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  transferType: z.enum(["TAXI", "PRIVATE_CAR", "SHUTTLE", "BOAT"]),
  durationMinutes: z.number().int().min(5).max(1440),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((v) => v.toUpperCase()),
  priceAdultCents: money,
  priceChildCents: money.default(0),
  tiers: z.array(transferRouteTierSchema).max(20).default([]),
});

export const transferSchema = z
  .object({
    name: z.string().trim().min(3).max(160),
    slug: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((v) => (v ? v : undefined)),
    shortDescription: z.string().trim().min(10).max(300),
    description: z.string().trim().min(20).max(20000),
    routes: z.array(transferRouteSchema).min(1).max(20),
    meetingPoint: optionalText(200),
    pickupInfo: optionalText(500),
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
    submit: z.boolean().default(false),
  });

export type TransferInput = z.infer<typeof transferSchema>;
export type TransferRouteInput = z.infer<typeof transferRouteSchema>;
export type TransferRouteTierInput = z.infer<typeof transferRouteTierSchema>;

/** A transfer route resolved for display on the trip page (destination names in place of ids). */
export type TransferRouteDisplay = {
  fromName: string;
  toName: string;
  departTimes: string[];
  transferType: string;
  durationMinutes: number;
  currency: string;
  priceAdultCents: number;
  priceChildCents: number;
  tiers: {
    vehicleType: string;
    passengersWithLuggage: number;
    passengersNoLuggage: number;
    priceCents: number;
  }[];
};