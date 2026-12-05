import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api";
import { transferTypeLabel, type TransferInput } from "@/lib/transfer-schema";

/**
 * Server-side helpers for supplier transfer services (Product with
 * serviceKind "TRANSFER").
 */

export type TransferPlaces = { fromName: string; toName: string };

/** Product columns derived from a validated transfer payload. */
export function transferProductData(input: TransferInput, places: TransferPlaces) {
  // Transfers are short hops; store the duration in hours like tours do so
  // cards, filters and the trip page keep working unchanged.
  const durationHours = Math.max(0.5, Math.round((input.durationMinutes / 60) * 100) / 100);
  return {
    name: input.name,
    shortTitle: `${places.fromName} → ${places.toName}`,
    subtitle: `${transferTypeLabel(input.transferType)} · ${places.fromName} → ${places.toName}`,
    description: input.description,
    shortDescription: input.shortDescription,
    serviceKind: "TRANSFER",
    transferFromId: input.fromDestinationId,
    transferToId: input.toDestinationId,
    transferType: input.transferType,
    vehicle: input.vehicle ?? null,
    // Storefront destination pages use the drop-off point as the destination.
    destinationId: input.toDestinationId,
    destinationLinks: JSON.stringify([
      { id: input.fromDestinationId, regions: [] },
      { id: input.toDestinationId, regions: [] },
    ]),
    categoryLinks: "[]",
    tripLength: "DAY",
    durationHours,
    durationLabel: `${input.durationMinutes} min transfer`,
    tourType: "PRIVATE",
    minParticipants: 1,
    maxParticipants: input.tiers.length > 0 ? (input.tiers[0].passengersWithLuggage ?? 1) : 1,
    defaultCapacity: input.tiers.length > 0 ? (input.tiers[0].passengersWithLuggage ?? 1) : 1,
    meetingPoint: input.meetingPoint ?? null,
    pickupInfo: input.pickupInfo ?? null,
    departInfo: input.departInfo ?? null,
    currency: input.currency,
    priceAdultCents: input.priceAdultCents,
    priceChildCents: input.priceChildCents,
    instantConfirm: input.instantConfirm,
    freeCancellation: input.freeCancellation,
    familyFriendly: true,
  };
}

/** Resolves the two destination names, or throws a 400 for an unknown id. */
export async function transferPlaceNames(fromId: string, toId: string): Promise<TransferPlaces> {
  const rows = await prisma.destination.findMany({
    where: { id: { in: [fromId, toId] } },
    select: { id: true, name: true },
  });
  const from = rows.find((r) => r.id === fromId);
  const to = rows.find((r) => r.id === toId);
  if (!from || !to) throw new ApiError(400, "Unknown destination", "validation");
  return { fromName: from.name, toName: to.name };
}

/** Replaces the product's photos with the payload's media rows. */
export async function syncTransferMedia(
  tx: Prisma.TransactionClient,
  productId: string,
  media: { url: string; alt?: string }[]
) {
  await tx.productMedia.deleteMany({ where: { productId } });
  for (const [index, item] of media.entries()) {
    await tx.productMedia.create({
      data: {
        productId,
        url: item.url,
        alt: item.alt ?? "",
        isPrimary: index === 0,
        sortOrder: index,
      },
    });
  }
}

/** Loads a transfer owned by this supplier (tours are not editable here). */
export async function findOwnedTransfer(productId: string, supplierId: string) {
  return prisma.product.findFirst({
    where: { id: productId, supplierId, serviceKind: "TRANSFER" },
  });
}

/** "Ngurah Rai Airport → Ubud", or null for legacy rows without both ends. */
export function transferRouteLabel(t: {
  transferFrom?: { name: string } | null;
  transferTo?: { name: string } | null;
}): string | null {
  if (!t.transferFrom?.name || !t.transferTo?.name) return null;
  return `${t.transferFrom.name} → ${t.transferTo.name}`;
}
