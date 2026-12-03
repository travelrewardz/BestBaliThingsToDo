import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Badge, ButtonLink, EmptyState, SmartImage } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireSupplierPanel, productStatusTone, statusLabel } from "@/lib/supplier";
import { effectiveFromPriceCents } from "@/lib/tours";
import { transferTypeLabel } from "@/lib/transfer-schema";
import { SupplierTransferActions } from "@/components/SupplierTransferActions";

export const metadata: Metadata = { title: "Transfers" };

export default async function SupplierTransfersPage() {
  const { supplier } = await requireSupplierPanel();

  const transfers = await prisma.product.findMany({
    where: { supplierId: supplier.id, serviceKind: "TRANSFER" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      transferType: true,
      vehicle: true,
      durationLabel: true,
      priceAdultCents: true,
      currency: true,
      transferFrom: { select: { name: true } },
      transferTo: { select: { name: true } },
      media: {
        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
        take: 1,
        select: { url: true },
      },
      options: { select: { priceAdultCents: true, tiers: { select: { priceCents: true } } } },
      _count: { select: { items: true } },
    },
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Catalog</p>
          <h1 className="font-display text-3xl font-bold text-slate-900">Transfer services</h1>
          <p className="mt-1 text-sm text-slate-500">
            {transfers.length} transfer{transfers.length === 1 ? "" : "s"} — destination-to-destination
            rides such as taxis, shuttles and private cars.
          </p>
        </div>
        <ButtonLink href="/supplier/transfers/new" variant="dark">
          + New transfer
        </ButtonLink>
      </div>

      {transfers.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No transfer services yet"
            message="Add a taxi or shuttle between two destinations — it appears on /bali-transfer-services once the admin team approves it."
            icon="🚐"
            action={
              <ButtonLink href="/supplier/transfers/new" variant="dark">
                + New transfer
              </ButtonLink>
            }
          />
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {transfers.map((transfer) => {
            const effective = effectiveFromPriceCents(transfer.priceAdultCents, transfer.options);
            const route =
              transfer.transferFrom && transfer.transferTo
                ? `${transfer.transferFrom.name} → ${transfer.transferTo.name}`
                : transfer.name;
            const meta = [
              transferTypeLabel(transfer.transferType),
              transfer.vehicle,
              transfer.durationLabel,
              `${transfer._count.items} booking${transfer._count.items === 1 ? "" : "s"}`,
            ]
              .filter((p): p is string => Boolean(p))
              .join(" · ");

            return (
              <li key={transfer.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                <Link
                  href={`/supplier/transfers/${transfer.id}/edit`}
                  className="relative h-20 w-full shrink-0 overflow-hidden rounded-xl sm:h-16 sm:w-24"
                >
                  <SmartImage
                    src={transfer.media[0]?.url}
                    alt={transfer.name}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/supplier/transfers/${transfer.id}/edit`}
                      className="font-display text-lg font-bold text-slate-900 hover:text-brand-700"
                    >
                      {route}
                    </Link>
                    <Badge tone={productStatusTone(transfer.status)}>{statusLabel(transfer.status)}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500">{meta}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {effective > 0 ? (
                      <>
                        {"price "}
                        <span className="font-semibold text-slate-700">
                          {formatMoney(effective, transfer.currency)}
                        </span>{" "}
                        per vehicle
                      </>
                    ) : (
                      "no price set"
                    )}
                  </p>
                </div>

                <SupplierTransferActions transferId={transfer.id} transferName={route} />
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Drafts stay private. Use <strong>Submit for review</strong> to send a transfer to the admin team.
      </p>
    </>
  );
}
