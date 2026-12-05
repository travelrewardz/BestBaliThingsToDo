import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireSupplierPanel } from "@/lib/supplier";
import { SupplierTransferForm, type TransferFormValues } from "@/components/SupplierTransferForm";

export const metadata: Metadata = { title: "New transfer" };

const emptyTransfer = (currency: string): TransferFormValues => ({
  name: "",
  slug: "",
  shortDescription: "",
  description: "",
  fromDestinationId: "",
  toDestinationId: "",
  transferType: "PRIVATE_CAR",
  durationMinutes: "60",
  currency,
  priceAdult: "",
  priceChild: "",
  tier1Price: "",
  tier1VehicleType: "PRIVATE_CAR",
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
  meetingPoint: "",
  pickupInfo: "",
  departInfo: "",
  instantConfirm: true,
  freeCancellation: true,
  photoUrl: "",
});

export default async function NewSupplierTransferPage() {
  const { supplier } = await requireSupplierPanel();
  const destinations = await prisma.destination.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, region: true },
  });

  return (
    <>
      <Link href="/supplier/transfers" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to transfer services
      </Link>
      <div className="mt-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">New transfer service</h1>
        <p className="mt-1 text-sm text-slate-500">
          A fixed-price ride from one destination to another — airport taxi, shared shuttle or a
          private car with driver.
        </p>
      </div>
      <div className="mt-6">
        <SupplierTransferForm
          mode="create"
          initial={emptyTransfer(supplier.currency ?? "USD")}
          destinations={destinations}
        />
      </div>
    </>
  );
}
