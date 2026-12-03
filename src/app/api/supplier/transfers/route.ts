import { handle, jsonOk, ApiError, parseJson, requireApiUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { notifyRole } from "@/lib/notifications";
import { transferSchema } from "@/lib/transfer-schema";
import { transferPlaceNames, transferProductData, syncTransferMedia } from "@/lib/transfers";
import { uniqueTourSlug } from "@/lib/tours";

/**
 * POST /api/supplier/transfers — create a transfer service (taxi / shuttle
 * between two destinations) for the signed-in supplier. Saves as DRAFT, or
 * submits for admin review when `submit` is true.
 */
export async function POST(req: Request) {
  return handle(req, async (req) => {
    const user = await requireApiUser(req, { roles: ["SUPPLIER"] });
    if (!user.supplierId) throw new ApiError(403, "No supplier profile on this account", "no_supplier");

    const input = await parseJson(req, transferSchema);
    const places = await transferPlaceNames(input.fromDestinationId, input.toDestinationId);
    const slug = await uniqueTourSlug(input.slug ?? `${input.name} ${places.fromName} ${places.toName}`);
    const submit = input.submit;

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          ...transferProductData(input, places),
          slug,
          supplierId: user.supplierId!,
          status: submit ? "SUBMITTED" : "DRAFT",
          submittedAt: submit ? new Date() : null,
        },
        select: { id: true, name: true, slug: true, status: true },
      });
      await syncTransferMedia(tx, created.id, input.media);
      return created;
    });

    await audit({
      user,
      action: submit ? "supplier.transfer.submit" : "supplier.transfer.create",
      entityType: "Product",
      entityId: product.id,
      summary: `${user.name} ${submit ? "submitted" : "created"} transfer "${product.name}".`,
    });

    if (submit) {
      await notifyRole("ADMIN", {
        type: "SYSTEM",
        title: "New transfer submitted for review",
        body: product.name,
        link: "/admin",
      });
    }

    return jsonOk({ transfer: product }, { status: 201 });
  });
}
