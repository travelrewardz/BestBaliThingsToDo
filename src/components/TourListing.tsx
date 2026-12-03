import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TourCard } from "@/components/TourCard";

export type TourListingProps = {
  title: string;
  icon: string;
  blurb: string;
  where?: Prisma.ProductWhereInput;
  links?: { label: string; href: string }[];
  emptyMessage?: string;
};

/**
 * Shared storefront collection listing — powers /tours, /bali-activities,
 * /bali-package-tours and /bali-transfer-services.
 */
export async function TourListing({
  title,
  icon,
  blurb,
  where = {},
  links = [],
  emptyMessage = "No published tours in this collection yet — check back soon.",
}: TourListingProps) {
  const tours = await prisma.product.findMany({
    // Transfer rides have their own page (/bali-transfer-services), so they
    // stay out of the tour collections unless a caller asks for them.
    where: { status: "PUBLISHED", serviceKind: { not: "TRANSFER" }, ...where },
    orderBy: [{ bookingCount: "desc" }, { ratingAvg: "desc" }],
    include: {
      destination: { select: { name: true, slug: true } },
      supplier: { select: { companyName: true } },
      media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      options: { include: { tiers: { orderBy: { sortOrder: "asc" } } } },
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
            <span className="text-white">{title}</span>
          </nav>
          <h1 className="mt-3 font-display text-3xl font-bold text-white md:text-4xl">
            {icon} {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-brand-100 md:text-base">{blurb}</p>
          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-sunset-300">
            {tours.length} {tours.length === 1 ? "experience" : "experiences"} available
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        {tours.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tours.map((t, i) => (
              <TourCard key={t.id} tour={t} priority={i < 4} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
            {emptyMessage}
          </p>
        )}

        {links.length > 0 && (
          <div className="mt-10 flex flex-wrap justify-center gap-2">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:border-brand-400 hover:text-brand-700"
              >
                {l.label}
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
