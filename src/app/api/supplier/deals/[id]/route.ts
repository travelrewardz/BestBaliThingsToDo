import { z } from "zod";
import { handle, jsonOk, ApiError, parseJson, requireApiUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

const patchSchema = z.object({
  kind: z.enum(["COUPON", "PROMOTION"]),
  active: z.boolean(),
});

const kindSchema = z.enum(["COUPON", "PROMOTION"]);

/** A deal is the supplier's only when its supplierIds list names them. */
function ownsSupplierList(json: string | null, supplierId: string): boolean {
  if (!json) return false;
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) && arr.includes(supplierId);
  } catch {
    return false;
  }
}

async function requireOwnedDeal(id: string, kind: "COUPON" | "PROMOTION", supplierId: string) {
  if (kind === "COUPON") {
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon || !ownsSupplierList(coupon.supplierIds, supplierId)) {
      throw new ApiError(404, "Deal not found", "not_found");
    }
    return coupon;
  }
  const promotion = await prisma.promotion.findUnique({ where: { id } });
  if (!promotion || !ownsSupplierList(promotion.supplierIds, supplierId)) {
    throw new ApiError(404, "Deal not found", "not_found");
  }
  return promotion;
}

/** PATCH /api/supplier/deals/[id] — pause or re-activate a deal. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async (req) => {
    const { id } = await ctx.params;
    const user = await requireApiUser(req, { roles: ["SUPPLIER"] });
    if (!user.supplierId) throw new ApiError(403, "No supplier profile on this account", "no_supplier");

    const input = await parseJson(req, patchSchema);
    await requireOwnedDeal(id, input.kind, user.supplierId);

    if (input.kind === "COUPON") {
      await prisma.coupon.update({ where: { id }, data: { active: input.active } });
    } else {
      await prisma.promotion.update({ where: { id }, data: { active: input.active } });
    }

    await audit({
      user,
      action: "supplier.deal.update",
      entityType: input.kind === "COUPON" ? "Coupon" : "Promotion",
      entityId: id,
      summary: `${user.name} ${input.active ? "activated" : "paused"} a ${input.kind.toLowerCase()}.`,
    });

    return jsonOk({ id, active: input.active });
  });
}

/** DELETE /api/supplier/deals/[id]?kind=COUPON|PROMOTION — remove a deal. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async (req) => {
    const { id } = await ctx.params;
    const user = await requireApiUser(req, { roles: ["SUPPLIER"] });
    if (!user.supplierId) throw new ApiError(403, "No supplier profile on this account", "no_supplier");

    const kind = kindSchema.parse(new URL(req.url).searchParams.get("kind") ?? "COUPON");
    await requireOwnedDeal(id, kind, user.supplierId);

    if (kind === "COUPON") {
      await prisma.coupon.delete({ where: { id } });
    } else {
      await prisma.promotion.delete({ where: { id } });
    }

    await audit({
      user,
      action: "supplier.deal.delete",
      entityType: kind === "COUPON" ? "Coupon" : "Promotion",
      entityId: id,
      summary: `${user.name} deleted a ${kind.toLowerCase()}.`,
    });

    return jsonOk({ deleted: true });
  });
}
