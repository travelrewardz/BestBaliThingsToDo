import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSupplierPanel } from "@/lib/supplier";
import { SupplierTransferForm, type TransferFormValues } from "@/components/SupplierTransferForm";
import type { TransferType } from "@/lib/transfer-schema";

export const metadata: Metadata = { title: "Edit transfer" };

const money = (cents: number | null | undefined) =>
  cents && cents > 0 ? (cents / 100).toFixed(2) : "";

export default async function EditSupplierTransferPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supplier } = await requireSupplierPanel();

  const [transfer, destinations] = await Promise.all([
    prisma.product.findFirst({
      where: { id, supplierId: supplier.id, serviceKind: "TRANSFER" },
      include: {
        media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      },
    }),
    prisma.destination.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, region: true },
    }),
  ]);

  if (!transfer) notFound();

  const initial: TransferFormValues = {
    name: transfer.name,
    slug: transfer.slug,
    shortDescription: transfer.shortDescription ?? "",
    description: transfer.description,
    fromDestinationId: transfer.transferFromId ?? "",
    toDestinationId: transfer.transferToId ?? "",
    transferType: (transfer.transferType ?? "PRIVATE_CAR") as TransferType,
    durationMinutes: String(Math.max(5, Math.round(transfer.durationHours * 60))),
    currency: transfer.currency,
    priceAdult: money(transfer.priceAdultCents),
    priceChild: money(transfer.priceChildCents),
    tier1Price: "",
    tier1VehicleType: transfer.vehicle ?? "PRIVATE_CAR",
    tier1PassengersWithLuggage: "4",
    tier1PassengersNoLuggage: "2",
    tier2Price: "",
    tier2VehicleType: "PRIVATE_CAR",
    tier2PassengersWithLuggage: "3",
    tier2PassengersNoLuggage: "2",
    tier3Price: "",
    tier3VehicleType: "PRIVATE_CAR",
    tier3PassengersWithLuggage: "2",
    tier3PassengersNoLuggage: "1",
    meetingPoint: transfer.meetingPoint ?? "",
    pickupInfo: transfer.pickupInfo ?? "",
    departInfo: "",
    instantConfirm: transfer.instantConfirm,
    freeCancellation: transfer.freeCancellation,
    photoUrl: transfer.media[0]?.url ?? "",
  };

  return (
    <>
      <Link href="/supplier/transfers" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to transfer services
      </Link>
      <div className="mt-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">{transfer.name}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Editing <span className="font-mono text-xs">/{transfer.slug}</span>
        </p>
      </div>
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
