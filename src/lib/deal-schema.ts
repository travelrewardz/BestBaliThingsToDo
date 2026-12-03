import { z } from "zod";
import { MAX_MONEY_CENTS } from "@/lib/tour-schema";

/**
 * Validation for the deals a supplier creates from their console: a coupon
 * code customers type at checkout, or an automatic promotion.
 */

const money = z.number().int().min(0).max(MAX_MONEY_CENTS);

/** ISO date string (YYYY-MM-DD from <input type="date">) → Date | null. */
const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? new Date(v) : null))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), { message: "Invalid date" });

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3)
      .max(40)
      .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, - and _ only"),
    description: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => v || undefined),
    type: z.enum(["PERCENT", "FIXED"]).default("PERCENT"),
    /** PERCENT: 1-100, FIXED: cents off. */
    value: z.number().int().min(1).max(MAX_MONEY_CENTS),
    minBookingCents: money.optional(),
    maxDiscountCents: money.optional(),
    startDate: optionalDate,
    endDate: optionalDate,
    usageLimit: z.number().int().min(1).max(1_000_000).optional(),
    perUserLimit: z.number().int().min(1).max(100).default(1),
  })
  .superRefine((v, ctx) => {
    if (v.type === "PERCENT" && v.value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "A percentage discount cannot exceed 100",
      });
    }
    if (v.startDate && v.endDate && v.endDate < v.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "The end date must be after the start date",
      });
    }
  });

export const promotionSchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    type: z
      .enum(["EARLY_BIRD", "LAST_MINUTE", "SEASONAL", "SUPPLIER_SPECIFIC", "PRODUCT_SPECIFIC"])
      .default("SEASONAL"),
    /** Percent off, stored as basis points. */
    discountPercent: z.number().int().min(1).max(90),
    dateFrom: optionalDate,
    dateTo: optionalDate,
    /** EARLY_BIRD: book at least N days ahead. */
    leadDaysMin: z.number().int().min(0).max(730).optional(),
    /** LAST_MINUTE: book within N days. */
    leadDaysMax: z.number().int().min(0).max(730).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.dateFrom && v.dateTo && v.dateTo < v.dateFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateTo"],
        message: "The end date must be after the start date",
      });
    }
  });

export type CouponInput = z.infer<typeof couponSchema>;
export type PromotionInput = z.infer<typeof promotionSchema>;

export const PROMOTION_TYPES = [
  { value: "SEASONAL", label: "Seasonal sale" },
  { value: "EARLY_BIRD", label: "Early bird" },
  { value: "LAST_MINUTE", label: "Last minute" },
  { value: "SUPPLIER_SPECIFIC", label: "Supplier-wide" },
  { value: "PRODUCT_SPECIFIC", label: "Selected tours" },
] as const;
