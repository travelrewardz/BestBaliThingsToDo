import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { buildMetadata } from "@/lib/seo";
import { parseDestinationLinks } from "@/lib/tours";
import { SmartImage } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Bali Tour Destinations",
  description:
    "Explore Bali by destination — Ubud, Uluwatu, Nusa Penida, Kintamani and more, with the tours and activities available in each area.",
  path: "/bali-tour-destination",
});

export default async function BaliTourDestinationPage() {
  const destinations = await prisma.destination.findMany({
    where: { active: true, isGroup: false },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      region: true,
      description: true,
      heroImage: true,
      image: true,
    },
  });

  // Tour quantity per destination. Counts match /destination/<slug>: published
  // tours linked to the destination as primary or via destinationLinks.
  // Transfers are excluded — they are not tours.
  const tourLinks = await prisma.product.findMany({
    where: { status: "PUBLISHED", serviceKind: "TOUR" },
    select: { destinationId: true, destinationLinks: true },
  });
  const tourCounts = new Map<string, number>();
  for (const tour of tourLinks) {
    const ids = new Set<string>();
    if (tour.destinationId) ids.add(tour.destinationId);
    for (const link of parseDestinationLinks(tour.destinationLinks)) {
      ids.add(link.id);
    }
    for (const id of ids) tourCounts.set(id, (tourCounts.get(id) ?? 0) + 1);
  }

  return (
    <>
      <section className="bg-brand-900">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <nav className="text-xs font-semibold text-brand-200" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <span className="mx-2 text-brand-400">/</span>
            <span className="text-white">Destinations</span>
          </nav>
          <h1 className="mt-3 font-display text-3xl font-bold text-white md:text-4xl">
            📍 Bali tour destinations
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-brand-100 md:text-base">
            Pick the part of Bali you want to explore — every area below lists the
            tours, activities and experiences that run there.
          </p>
          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-sunset-300">
            {destinations.length} {destinations.length === 1 ? "destination" : "destinations"}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        {destinations.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {destinations.map((d) => (
              <Link
                key={d.id}
                href={`/destination/${d.slug}`}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-lg"
              >
                <span className="relative block aspect-[4/3] overflow-hidden bg-brand-800">
                  <SmartImage
                    src={d.heroImage || d.image}
                    alt={d.name}
                    fill
                    sizes="(max-width: 640px) 100vw, 25vw"
                    className="transition-transform duration-500 group-hover:scale-105"
                  />
                </span>
                <span className="block p-4">
                  <span className="block font-display text-lg font-bold text-slate-900">
                    {d.name}
                  </span>
                  {d.region && (
                    <span className="mt-0.5 block text-xs font-bold uppercase tracking-widest text-sunset-500">
                      {d.region}
                    </span>
                  )}
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
                    🧭 {tourCounts.get(d.id) ?? 0}{" "}
                    {(tourCounts.get(d.id) ?? 0) === 1 ? "tour" : "tours"}
                  </span>
                  {d.description && (
                    <span className="mt-2 line-clamp-2 block text-sm text-slate-500">
                      {d.description}
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
            No destinations published yet — add them in Admin → Destinations.
          </p>
        )}
      </section>
    </>
  );
}
