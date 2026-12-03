import type { ZodType } from "zod";
import { z } from "zod";
import { handle, jsonOk, ApiError, readJson, requireApiUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { Prisma } from "@prisma/client";
import { couponSchema, promotionSchema } from "@/lib/deal-schema";

const KINDS = z.enum(["COUPON", "PROMOTION"]);

function validate<S extends ZodType>(schema: S, body: Record<string, unknown>): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    throw new ApiError(400, `${where}${issue?.message ?? "Invalid input"}`, "validation");
  }
  return result.data;
}

/**
 * POST /api/supplier/deals — create a deal for the signed-in supplier.
 *  - kind COUPON     → a code customers type at checkout (scoped to the supplier)
 *  - kind PROMOTION  → an automatic discount applied when dates qualify
 */
export async function POST(req: Request) {
  return handle(req, async (req) => {
    const user = await requireApiUser(req, { roles: ["SUPPLIER"] });
    if (!user.supplierId) throw new ApiError(403, "No supplier profile on this account", "no_supplier");
    const supplierId = user.supplierId;

    const body = await readJson(req);
    const kind = KINDS.safeParse(body.kind);
    if (!kind.success) throw new ApiError(400, "Unknown deal type", "validation");

    if (kind.data === "COUPON") {
      const input = validate(couponSchema, body);
      try {
        const coupon = await prisma.coupon.create({
          data: {
            code: input.code,
            description: input.description ?? null,
            type: input.type,
            value: input.value,
            minBookingCents: input.minBookingCents ?? null,
            maxDiscountCents: input.maxDiscountCents ?? null,
            startDate: input.startDate,
            endDate: input.endDate,
            usageLimit: input.usageLimit ?? null,
            perUserLimit: input.perUserLimit,
            supplierIds: JSON.stringify([supplierId]),
            active: true,
            createdBy: user.id,
          },
          select: { id: true, code: true },
        });
        await audit({
          user,
          action: "supplier.coupon.create",
          entityType: "Coupon",
          entityId: coupon.id,
          summary: `${user.name} created coupon ${coupon.code}.`,
        });
        return jsonOk({ coupon }, { status: 201 });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          throw new ApiError(409, "That coupon code is already in use", "duplicate_code");
        }
        throw err;
      }
    }

    const input = validate(promotionSchema, body);
    const promotion = await prisma.promotion.create({
      data: {
        name: input.name,
        type: input.type,
        discountBps: input.discountPercent * 100,
        dateFrom: input.dateFrom,
        dateTo: input.dateTo,
        leadDaysMin: input.leadDaysMin ?? null,
        leadDaysMax: input.leadDaysMax ?? null,
        supplierIds: JSON.stringify([supplierId]),
        active: true,
      },
      select: { id: true, name: true },
    });
    await audit({
      user,
      action: "supplier.promotion.create",
      entityType: "Promotion",
      entityId: promotion.id,
      summary: `${user.name} created promotion "${promotion.name}".`,
    });
    return jsonOk({ promotion }, { status: 201 });
  });
}
