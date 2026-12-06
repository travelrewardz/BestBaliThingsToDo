import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/admin/DataTable";
import { DestinationForm } from "@/components/admin/DestinationForm";

export const metadata: Metadata = { title: "Edit destination" };

export default async function EditDestinationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await prisma.destination.findUnique({ where: { id } });
  if (!d) notFound();

  const parents = await prisma.destination.findMany({
    where: { isGroup: true, id: { not: d.id } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  return (
    <>
      <Link href="/admin/destinations" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to destinations
      </Link>
      <PageHeader title={d.name} subtitle={`Editing /${d.slug}`} />
      <DestinationForm
        mode="edit"
        destinationId={d.id}
        parents={parents}
        initial={{
          name: d.name,
          slug: d.slug,
          region: d.region ?? "",
          description: d.description ?? "",
          intro: d.intro ?? "",
          ctaText: d.ctaText ?? "",
          ctaDescription: d.ctaDescription ?? "",
          title: d.title ?? "",
          highlights: (() => {
            try {
              const arr = JSON.parse(d.highlights ?? "[]");
              if (!Array.isArray(arr)) return [];
              return arr
                .map((x: unknown) => ({ title: String((x as { title?: unknown })?.title ?? ""), description: String((x as { description?: unknown })?.description ?? "") }))
                .filter((x) => x.title);
            } catch {
              return [];
            }
          })(),
          heroImage: d.heroImage ?? "",
          image: d.image ?? "",
          isGroup: d.isGroup,
          parentId: d.parentId ?? "",
          sortOrder: String(d.sortOrder),
          active: d.active,
        }}
      />
    </>
  );
}
