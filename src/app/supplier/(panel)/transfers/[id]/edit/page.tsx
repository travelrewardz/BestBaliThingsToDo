import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSupplierPanel } from "@/lib/supplier";
import { SupplierTransferForm, type TransferFormValues } from "@/components/SupplierTransferForm";
import { findOwnedTransfer, parseTransferRoutes } from "@/lib/transfers";
import { type TransferType } from "@/lib/transfer-schema";

export const metadata: Metadata = { title: "Edit transfer" };

export default async function EditSupplierTransferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supplier } = await requireSupplierPanel();
  const transfer = await findOwnedTransfer(id, supplier.id);
  if (!transfer) notFound();

  const destinations = await prisma.destination.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, region: true, isGroup: true, parentId: true },
  });

  const routes = parseTransferRoutes(transfer);
  const initial: TransferFormValues = {
    name: transfer.name,
    slug: transfer.slug,
    shortDescription: transfer.shortDescription ?? "",
    description: transfer.description,
    routes: routes.map((r) => ({
      fromDestinationId: r.fromDestinationId,
      toDestinationId: r.toDestinationId,
      departPoint: r.departPoint ?? "",
      departTimes: Array.isArray(r.departTimes) ? r.departTimes.join(", ") : "",
      transferType: r.transferType,
      durationMinutes: String(r.durationMinutes),
      currency: r.currency,
      priceAdult: r.priceAdultCents ? (r.priceAdultCents / 100).toFixed(2) : "",
      priceChild: r.priceChildCents ? (r.priceChildCents / 100).toFixed(2) : "",
      tiers: (r.tiers ?? []).map((t) => ({
        vehicleType: t.vehicleType ?? "",
        passengersWithLuggage: String(t.passengersWithLuggage ?? 1),
        passengersNoLuggage: String(t.passengersNoLuggage ?? 1),
        price: t.priceCents ? (t.priceCents / 100).toFixed(2) : "",
      })),
    })),
    meetingPoint: transfer.meetingPoint ?? "",
    pickupInfo: transfer.pickupInfo ?? "",
    instantConfirm: transfer.instantConfirm,
    freeCancellation: transfer.freeCancellation,
    photoUrl: transfer.media?.[0]?.url ?? "",
  };

  if (initial.routes.length === 0) {
    initial.routes = [
      {
        fromDestinationId: transfer.transferFromId ?? "",
        toDestinationId: transfer.transferToId ?? "",
        departPoint: "",
        departTimes: transfer.departInfo ?? "",
        transferType: (transfer.transferType ?? "PRIVATE_CAR") as TransferType,
        durationMinutes: String(Math.round((transfer.durationHours ?? 1) * 60)),
        currency: transfer.currency,
        priceAdult: transfer.priceAdultCents ? (transfer.priceAdultCents / 100).toFixed(2) : "",
        priceChild: transfer.priceChildCents ? (transfer.priceChildCents / 100).toFixed(2) : "",
        tiers: [],
      },
    ];
  }

  return (
    <>
      <Link href="/supplier/transfers" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to transfers
      </Link>
      <div className="mt-6">
        <SupplierTransferForm
          mode="edit"
          transferId={transfer.id}
          status={transfer.status}
          adminNote={transfer.adminNote}
          initial={initial}
          destinations={destinations}
        />
      </div>
    </>
  );
}