import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TourCard } from "@/components/TourCard";
import { buildMetadata, getSeoMeta, jsonLd, breadcrumbJsonLd, absoluteUrl } from "@/lib/seo";
import { SmartImage } from "@/components/ui";
import { mdToHtml } from "@/lib/md";

export const dynamic = "force-dynamic";

async function loadDestination(slug: string) {
  return prisma.destination.findFirst({
    where: { slug, active: true, isGroup: false },
    select: { id: true, name: true, slug: true, region: true, description: true, intro: true, ctaText: true, ctaDescription: true, title: true, highlights: true, heroImage: true, image: true },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const destination = await loadDestination(slug).catch(() => null);
  if (!destination) return { title: "Destination not found" };
  const meta = await getSeoMeta("DESTINATION", destination.id).catch(() => null);
  return buildMetadata({
    title: meta?.title || destination.name,
    description:
      meta?.description ||
      destination.intro ||
      destination.description ||
      `Tours, activities and experiences in ${destination.name}, Bali.`,
    path: `/destination/${destination.slug}`,
    image: destination.heroImage || destination.image,
    ogTitle: meta?.ogTitle,
    ogDescription: meta?.ogDescription,
    ogImage: meta?.ogImage,
    fallbackTitle: `${destination.name} tours`,
  });
}

export default async function DestinationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const destination = await loadDestination(slug);
  if (!destination) notFound();

  const [tours, otherDestinations] = await Promise.all([
    prisma.product.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { destinationId: destination.id },
          { destinationLinks: { contains: destination.id } },
        ],
      },
      orderBy: [{ bookingCount: "desc" }, { ratingAvg: "desc" }],
      include: {
        destination: { select: { name: true, slug: true } },
        supplier: { select: { companyName: true } },
        media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
        options: { include: { tiers: { orderBy: { sortOrder: "asc" } } } },
      },
    }),
    prisma.destination.findMany({
      where: { active: true, isGroup: false, id: { not: destination.id } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { name: true, slug: true },
      take: 12,
    }),
  ]);

  const highlightCards = (() => {
    try {
      const arr = JSON.parse(destination.highlights ?? "[]");
      if (!Array.isArray(arr)) return [];
      return arr
        .map((x: unknown) => ({ title: String((x as { title?: unknown })?.title ?? ""), description: String((x as { description?: unknown })?.description ?? "") }))
        .filter((x) => x.title);
    } catch {
      return [];
    }
  })();

  const base = absoluteUrl("/");
  const heroImg = destination.heroImage || destination.image || null;
  const jsonLdBlocks = [
    {
      "@type": "TouristDestination",
      name: destination.name,
      description:
        destination.intro ||
        destination.description ||
        `Tours, activities and experiences in ${destination.name}, Bali.`,
      url: absoluteUrl(`/destination/${destination.slug}`),
      ...(heroImg ? { image: absoluteUrl(heroImg, base) } : {}),
    },
    breadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: "Destinations", path: "/bali-tour-destination" },
        { name: destination.name, path: `/destination/${destination.slug}` },
      ],
      base
    ),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", "@graph": jsonLdBlocks }) }}
      />
      <section className="relative overflow-hidden bg-brand-900">
        {(destination.heroImage || destination.image) && (
          <div className="absolute inset-0">
            <SmartImage
              src={destination.heroImage || destination.image || ""}
              alt={destination.name}
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-brand-900 via-brand-900/80 to-brand-900/25" />
            <div className="absolute inset-0 bg-gradient-to-t from-brand-900/70 via-transparent to-brand-900/40" />
          </div>
        )}
        <div className="relative mx-auto max-w-7xl px-4 py-12">
          <nav className="text-xs font-semibold text-brand-200" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <span className="mx-2 text-brand-400">/</span>
            <span className="text-white">{destination.name}</span>
          </nav>
          <h1 className="mt-3 font-display text-3xl font-bold text-white md:text-4xl">
            {destination.region ? `📍 ${destination.name}` : destination.name}
          </h1>
          {destination.ctaDescription && (
            <p className="mt-3 max-w-2xl text-sm text-brand-100 md:text-base">
              {destination.ctaDescription}
            </p>
          )}
          {destination.ctaText && (
            <div className="mt-5">
              <a
                href="#experiences"
                className="inline-flex items-center justify-center rounded-xl bg-sunset-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-sunset-600 font-display"
              >
                {destination.ctaText}
              </a>
            </div>
          )}
          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-sunset-300">
            {tours.length} {tours.length === 1 ? "experience" : "experiences"} available
          </p>
        </div>
      </section>

      {(destination.title || destination.description || destination.intro || highlightCards.length > 0) && (
        <section className="mx-auto max-w-7xl px-4 py-12">
          <div className="mx-auto max-w-3xl text-center">
            {destination.title && (
              <h1 className="font-display text-3xl font-bold text-slate-900 md:text-4xl">
                {destination.title}
              </h1>
            )}
            {destination.description && (
              <div
                className="prose-bali mt-4 text-slate-700"
                dangerouslySetInnerHTML={{ __html: mdToHtml(destination.description) }}
              />
            )}
            {destination.intro && (
              <p className="mt-4 text-sm font-bold text-slate-800 md:text-base">
                {destination.intro}
              </p>
            )}
          </div>
          {highlightCards.length > 0 && (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {highlightCards.map((card, i) => (
                <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="font-display text-lg font-bold text-slate-900">{card.title}</h3>
                  {card.description && (
                    <p className="mt-2 text-sm text-slate-600">{card.description}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section id="experiences" className="mx-auto max-w-7xl px-4 py-12">
        {tours.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tours.map((t, i) => (
              <TourCard key={t.id} tour={t} priority={i < 4} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
            No published tours in this destination yet — check back soon.
          </p>
        )}

        {otherDestinations.length > 0 && (
          <div className="mt-12">
            <h2 className="text-lg font-bold text-slate-900">Explore other destinations</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherDestinations.map((d) => (
                <Link
                  key={d.slug}
                  href={`/destination/${d.slug}`}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:border-brand-400 hover:text-brand-700"
                >
                  {d.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
