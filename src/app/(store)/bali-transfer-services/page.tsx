import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Badge, SmartImage } from "@/components/ui";
import { buildMetadata } from "@/lib/seo";
import { formatMoney } from "@/lib/money";
import { transferTypeLabel } from "@/lib/transfer-schema";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Bali Transfer Services",
  description:
    "Private airport and hotel transfers in Bali — fixed-price taxis and shuttles between the airport, hotels and destinations, with meet & greet and flight tracking.",
  path: "/bali-transfer-services",
});

/**
 * Transfer services are published products with serviceKind "TRANSFER": a
 * ride between two destinations published from the supplier console.
 * Older listings whose title/subtitle/category says "transfer" are still
 * included so existing catalogue entries never disappear.
 */
export default async function BaliTransferServicesPage() {
  const transfers = await prisma.product.findMany({
    where: {
      status: "PUBLISHED",
      OR: [
        { serviceKind: "TRANSFER" },
        { name: { contains: "transfer", mode: "insensitive" } },
        { shortTitle: { contains: "transfer", mode: "insensitive" } },
        { subtitle: { contains: "transfer", mode: "insensitive" } },
        { category: { name: { contains: "transfer", mode: "insensitive" } } },
        { category: { slug: { contains: "transfer", mode: "insensitive" } } },
      ],
    },
    orderBy: [{ priceAdultCents: "asc" }],
    include: {
      transferFrom: { select: { name: true } },
      transferTo: { select: { name: true } },
      destination: { select: { name: true } },
      supplier: { select: { companyName: true } },
      media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
    },
  });

  return (
    <>
      <section className="bg-brand-900">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <nav className="text-xs font-semibold text-brand-200" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <span className="mx-2 text-brand-400">/</span>
            <span className="text-white">Transfer</span>
          </nav>
          <h1 className="mt-3 font-display text-3xl font-bold text-white md:text-4xl">
            🚐 Transfer services
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-brand-100 md:text-base">
            Fixed-price rides between destinations — airport taxis, shared shuttles and private cars
            with a driver, with meet &amp; greet and flight tracking.
          </p>
          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-sunset-300">
            {transfers.length} route{transfers.length === 1 ? "" : "s"} available
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        {transfers.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {transfers.map((t) => {
              const route =
                t.transferFrom && t.transferTo
                  ? `${t.transferFrom.name} → ${t.transferTo.name}`
                  : (t.shortTitle ?? t.name);
              return (
                <article
                  key={t.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-lg"
                >
                  <Link href={`/trip/${t.slug}`} className="relative block aspect-[16/9] overflow-hidden bg-slate-100">
                    <SmartImage
                      src={t.media[0]?.url}
                      alt={route}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="transition-transform duration-500 group-hover:scale-105"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="brand">{transferTypeLabel(t.transferType)}</Badge>
                      {t.vehicle && <span className="text-xs text-slate-500">{t.vehicle}</span>}
                    </div>
                    <Link
                      href={`/trip/${t.slug}`}
                      className="mt-2 font-display text-base font-bold text-slate-900 hover:text-brand-700"
                    >
                      {route}
                    </Link>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                      {t.shortDescription ?? t.subtitle}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      ⏱ {t.durationLabel ?? `${Math.round(t.durationHours * 60)} min`}
                      {t.supplier ? ` · by ${t.supplier.companyName}` : ""}
                    </p>
                    <div className="mt-auto flex items-end justify-between pt-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-slate-400">From</p>
                        <p className="text-lg font-extrabold text-brand-800">
                          {formatMoney(t.priceAdultCents, t.currency)}
                          <span className="text-xs font-medium text-slate-500"> / vehicle</span>
                        </p>
                      </div>
                      <Link
                        href={`/trip/${t.slug}`}
                        className="rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-800"
                      >
                        Book transfer
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
            No transfer services published yet — airport and hotel transfers published from the
            supplier console appear here.
          </p>
        )}

        <div className="mt-10 flex flex-wrap justify-center gap-2">
          {[
            { label: "All tours", href: "/tours" },
            { label: "1 Day Trips", href: "/bali-activities" },
            { label: "Deals & coupons", href: "/bali-deals-coupon" },
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:border-brand-400 hover:text-brand-700"
            >
              {l.label}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
