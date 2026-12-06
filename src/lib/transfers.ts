import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api";
import {
  transferTypeLabel,
  type TransferInput,
  type TransferRouteInput,
} from "@/lib/transfer-schema";

export type TransferPlaces = { fromName: string; toName: string };

/** Resolves all destination ids referenced by the routes; throws 400 on unknown. */
export async function resolveTransferDestinations(
  routes: TransferRouteInput[]
): Promise<Map<string, string>> {
  const ids = [...new Set(routes.flatMap((r) => [r.fromDestinationId, r.toDestinationId]))];
  const rows = await prisma.destination.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, _count: { select: { children: true } } },
  });
  const map = new Map(rows.map((r) => [r.id, r.name]));
  for (const id of ids) {
    if (!map.has(id)) throw new ApiError(400, "Unknown destination", "validation");
  }
  const main = rows.find((r) => r._count.children > 0);
  if (main) {
    throw new ApiError(400, `"${main.name}" is a main destination — pick one of its sub destinations instead.`, "validation");
  }
  return map;
}

/** Product columns derived from a validated transfer payload. */
export function transferProductData(
  input: TransferInput,
  places: TransferPlaces
) {
  const first = input.routes[0];
  const durationHours = Math.max(
    0.5,
    Math.round((first.durationMinutes / 60) * 100) / 100
  );
  return {
    name: input.name,
    shortTitle: `${places.fromName} → ${places.toName}`,
    subtitle: `${transferTypeLabel(first.transferType)} · ${places.fromName} → ${places.toName}`,
    description: input.description,
    shortDescription: input.shortDescription,
    serviceKind: "TRANSFER",
    transferFromId: first.fromDestinationId,
    transferToId: first.toDestinationId,
    transferType: first.transferType,
    vehicle: null,
    transferRoutes: JSON.stringify(input.routes),
    // Storefront destination pages use the drop-off point as the destination.
    destinationId: first.toDestinationId,
    destinationLinks: JSON.stringify([
      { id: first.fromDestinationId, regions: [] },
      { id: first.toDestinationId, regions: [] },
    ]),
    categoryLinks: "[]",
    tripLength: "DAY",
    durationHours,
    durationLabel: `${first.durationMinutes} min transfer`,
    tourType: "PRIVATE",
    minParticipants: 1,
    maxParticipants:
      first.tiers.length > 0
        ? (first.tiers[0].passengersWithLuggage ?? 1)
        : 1,
    defaultCapacity:
      first.tiers.length > 0
        ? (first.tiers[0].passengersWithLuggage ?? 1)
        : 1,
    meetingPoint: input.meetingPoint ?? null,
    pickupInfo: input.pickupInfo ?? null,
    departInfo: first.departTimes.join(", ") || null,
    currency: first.currency,
    priceAdultCents: first.priceAdultCents,
    priceChildCents: first.priceChildCents,
    instantConfirm: input.instantConfirm,
    freeCancellation: input.freeCancellation,
    familyFriendly: true,
    bookingCutoffHours: 2,
  };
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

/** Loads a transfer owned by this supplier. */
export async function findOwnedTransfer(productId: string, supplierId: string) {
  return prisma.product.findFirst({
    where: { id: productId, supplierId, serviceKind: "TRANSFER" },
    include: { media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] } },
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

/** Parse stored transferRoutes JSON into a typed array, falling back to legacy single route. */
export function parseTransferRoutes(product: Record<string, unknown> | null): TransferRouteInput[] {
  try {
    const raw = product?.transferRoutes;
    if (raw) {
      const parsed = JSON.parse(String(raw));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return (parsed as Record<string, unknown>[]).map((r) => {
          const t = r as Record<string, unknown>;
          const tiersRaw = Array.isArray(t.tiers) ? (t.tiers as unknown[]) : [];
          return {
            id: typeof t.id === "string" ? t.id : undefined,
            fromDestinationId: String(t.fromDestinationId ?? ""),
            toDestinationId: String(t.toDestinationId ?? ""),
            departPoint: typeof t.departPoint === "string" ? t.departPoint : undefined,
            departTimes: Array.isArray(t.departTimes)
              ? (t.departTimes as unknown[]).map((x) => String(x))
              : [],
            transferType: (t.transferType as TransferRouteInput["transferType"]) ?? "PRIVATE_CAR",
            durationMinutes: Number(t.durationMinutes) || 60,
            currency: String(t.currency ?? product?.currency ?? "USD"),
            priceAdultCents: Number(t.priceAdultCents ?? 0),
            priceChildCents: Number(t.priceChildCents ?? 0),
            tiers: tiersRaw.map((tier) => {
              const tt = tier as Record<string, unknown>;
              return {
                id: typeof tt.id === "string" ? tt.id : undefined,
                vehicleType: String(tt.vehicleType ?? ""),
                passengersWithLuggage: Number(tt.passengersWithLuggage ?? 1),
                passengersNoLuggage: Number(tt.passengersNoLuggage ?? 1),
                priceCents: Number(tt.priceCents ?? 0),
              };
            }),
          };
        });
      }
    }
  } catch {
    // fall through to legacy
  }
  // Legacy single-route fallback
  const fromId = product?.transferFromId;
  const toId = product?.transferToId;
  if (fromId && toId) {
    return [
      {
        fromDestinationId: String(fromId),
        toDestinationId: String(toId),
        departPoint: undefined,
        departTimes: product.departInfo
          ? String(product.departInfo)
              .split(",")
              .map((s: string) => s.trim())
              .filter(Boolean)
          : [],
        transferType: String(product.transferType ?? "PRIVATE_CAR") as TransferRouteInput["transferType"],
        durationMinutes: Math.round(Number(product.durationHours ?? 1) * 60),
        currency: String(product.currency ?? "USD"),
        priceAdultCents: Number(product.priceAdultCents ?? 0),
        priceChildCents: Number(product.priceChildCents ?? 0),
        tiers: [],
      },
    ];
  }
  return [];
}

/** Syncs ProductOption/OptionTier rows from the transfer routes so the
 *  standard booking flow (quote/create) can price a transfer booking. */
export async function syncTransferOptions(
  tx: Prisma.TransactionClient,
  productId: string,
  routes: TransferRouteInput[]
): Promise<void> {
  await tx.productOption.deleteMany({ where: { productId } });
  const ids = [...new Set(routes.flatMap((r) => [r.fromDestinationId, r.toDestinationId]))];
  const dests = await tx.destination.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const nameMap = new Map(dests.map((d) => [d.id, d.name]));
  for (const [ri, r] of routes.entries()) {
    const fromName = nameMap.get(r.fromDestinationId) ?? r.fromDestinationId;
    const toName = nameMap.get(r.toDestinationId) ?? r.toDestinationId;
    const option = await tx.productOption.create({
      data: {
        productId,
        name: `${fromName} → ${toName}`,
        startTime: r.departTimes[0] ?? null,
        priceAdultCents: r.priceAdultCents,
        priceChildCents: r.priceChildCents,
        priceInfantCents: 0,
        sortOrder: ri,
        active: true,
      },
    });
    const tiers =
      r.tiers.length > 0
        ? r.tiers
        : [
            {
              vehicleType: "Standard",
              passengersWithLuggage: 1,
              passengersNoLuggage: 1,
              priceCents: r.priceAdultCents,
            },
          ];
    for (const [ti, t] of tiers.entries()) {
      await tx.optionTier.create({
        data: {
          optionId: option.id,
          label: t.vehicleType || `Tier ${ti + 1}`,
          minPax: Math.max(1, t.passengersWithLuggage || 1),
          maxPax: Math.max(1, t.passengersWithLuggage || 1),
          priceCents: t.priceCents,
          sortOrder: ti,
        },
      });
    }
  }
}