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
  routes: [
    {
      fromDestinationId: "",
      toDestinationId: "",
      departPoint: "",
      departTimes: "",
      transferType: "PRIVATE_CAR",
      durationMinutes: "60",
      currency,
      priceAdult: "",
      priceChild: "",
      tiers: [],
    },
  ],
  meetingPoint: "",
  pickupInfo: "",
  instantConfirm: true,
  freeCancellation: true,
  photoUrl: "",
});

export default async function NewSupplierTransferPage() {
  const { supplier } = await requireSupplierPanel();
  const destinations = await prisma.destination.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, region: true, isGroup: true, parentId: true },
  });

  return (
    <>
      <Link href="/supplier/transfers" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to transfers
      </Link>
      <div className="mt-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">New transfer service</h1>
        <p className="mt-1 text-sm text-slate-500">
          A fixed-price ride between destinations — airport taxi, shared shuttle, private car or boat.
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