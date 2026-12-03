import { handle, jsonOk, ApiError, parseJson, requireApiUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { notifyRole } from "@/lib/notifications";
import { Prisma } from "@prisma/client";
import { transferSchema } from "@/lib/transfer-schema";
import {
  findOwnedTransfer,
  transferPlaceNames,
  transferProductData,
  syncTransferMedia,
} from "@/lib/transfers";
import { uniqueTourSlug, nextTourStatus } from "@/lib/tours";

async function requireOwnedTransfer(productId: string, supplierId: string) {
  const product = await findOwnedTransfer(productId, supplierId);
  if (!product) throw new ApiError(404, "Transfer not found", "not_found");
  return product;
}

/**
 * PATCH /api/supplier/transfers/[id] — update a transfer service.
 * `submit: true` moves a draft / rejected transfer back into admin review.
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async (req) => {
    const { id } = await ctx.params;
    const user = await requireApiUser(req, { roles: ["SUPPLIER"] });
    if (!user.supplierId) throw new ApiError(403, "No supplier profile on this account", "no_supplier");

    const existing = await requireOwnedTransfer(id, user.supplierId);
    const input = await parseJson(req, transferSchema);
    const places = await transferPlaceNames(input.fromDestinationId, input.toDestinationId);

    const slug =
      input.slug && input.slug !== existing.slug
        ? await uniqueTourSlug(input.slug, existing.id)
        : existing.slug;
    const transition = nextTourStatus(existing.status, input.submit);

    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: existing.id },
        data: { ...transferProductData(input, places), slug, ...transition },
        select: { id: true, name: true, slug: true, status: true },
      });
      await syncTransferMedia(tx, updated.id, input.media);
      return updated;
    });

    await audit({
      user,
      action: "supplier.transfer.update",
      entityType: "Product",
      entityId: product.id,
      summary: `${user.name} updated transfer "${product.name}" (${product.status}).`,
    });

    if (transition.submittedAt) {
      await notifyRole("ADMIN", {
        type: "SYSTEM",
        title: "Transfer resubmitted for review",
        body: product.name,
        link: "/admin",
      });
    }

    return jsonOk({ transfer: product });
  });
}

/** DELETE /api/supplier/transfers/[id] — remove a transfer that has no bookings. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async (req) => {
    const { id } = await ctx.params;
    const user = await requireApiUser(req, { roles: ["SUPPLIER"] });
    if (!user.supplierId) throw new ApiError(403, "No supplier profile on this account", "no_supplier");

    const existing = await requireOwnedTransfer(id, user.supplierId);
    const items = await prisma.bookingItem.count({ where: { productId: existing.id } });
    if (items > 0) {
      throw new ApiError(
        409,
        "This transfer has bookings and cannot be deleted. Ask support to unpublish it instead.",
        "has_bookings"
      );
    }

    try {
      await prisma.product.delete({ where: { id: existing.id } });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      const foreignKeyViolation =
        (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") ||
        message.includes("BookingItem_productId_fkey") ||
        message.includes("23001");
      if (foreignKeyViolation) {
        throw new ApiError(
          409,
          "This transfer has bookings and cannot be deleted. Ask support to unpublish it instead.",
          "has_bookings"
        );
      }
      throw err;
    }

    await audit({
      user,
      action: "supplier.transfer.delete",
      entityType: "Product",
      entityId: existing.id,
      summary: `${user.name} deleted transfer "${existing.name}".`,
    });

    return jsonOk({ deleted: true });
  });
}
