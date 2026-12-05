import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Badge, ButtonLink, EmptyState, SmartImage } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireSupplierPanel, productStatusTone, statusLabel } from "@/lib/supplier";
import { parseTransferRoutes } from "@/lib/transfers";
import { transferTypeLabel } from "@/lib/transfer-schema";

export const metadata: Metadata = { title: "Transfers" };

export default async function SupplierTransfersPage() {
  const { supplier } = await requireSupplierPanel();

  const products = await prisma.product.findMany({
    where: { supplierId: supplier.id, serviceKind: "TRANSFER" },
    orderBy: { createdAt: "desc" },
    include: {
      media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { url: true } },
    },
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Catalog</p>
          <h1 className="font-display text-3xl font-bold text-slate-900">My transfers</h1>
          <p className="mt-1 text-sm text-slate-500">
            {products.length} transfer{products.length === 1 ? "" : "s"} in your catalogue.
          </p>
        </div>
        <ButtonLink href="/supplier/transfers/new" variant="dark">
          + New transfer
        </ButtonLink>
      </div>

      {products.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No transfers yet"
            message="Create your first transfer service and submit it for review."
            icon="＼"
            action={
              <ButtonLink href="/supplier/transfers/new" variant="dark">
                + New transfer
              </ButtonLink>
            }
          />
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {products.map((t) => {
            const routes = parseTransferRoutes(t);
            const first = routes[0];
            return (
              <li key={t.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                <Link
                  href={`/supplier/transfers/${t.id}/edit`}
                  className="relative h-20 w-full shrink-0 overflow-hidden rounded-xl sm:h-16 sm:w-24"
                >
                  <SmartImage
                    src={t.media[0]?.url}
                    alt={t.name}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/supplier/transfers/${t.id}/edit`}
                      className="font-display text-lg font-bold text-slate-900 hover:text-brand-700"
                    >
                      {t.name}
                    </Link>
                    <Badge tone={productStatusTone(t.status)}>{statusLabel(t.status)}</Badge>
                    {first && (
                      <Badge tone="blue">{transferTypeLabel(first.transferType)}</Badge>
                    )}
                  </div>
                  {t.shortDescription && (
                    <p className="mt-0.5 truncate text-sm text-slate-500">{t.shortDescription}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">
                    {routes.length} route{routes.length === 1 ? "" : "s"}
                    {first ? ` · ${formatMoney(first.priceAdultCents, first.currency)}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/supplier/transfers/${t.id}/edit`}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}