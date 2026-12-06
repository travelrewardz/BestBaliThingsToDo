import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/admin/DataTable";
import { DestinationForm } from "@/components/admin/DestinationForm";

export const metadata: Metadata = { title: "New destination" };

export default async function NewDestinationPage({
  searchParams,
}: {
  searchParams: Promise<{ parent?: string }>;
}) {
  const { parent: parentParam } = await searchParams;
  const parents = await prisma.destination.findMany({
    where: { parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const parentId = parentParam && parents.some((p) => p.id === parentParam) ? parentParam : "";
  const parent = parents.find((p) => p.id === parentId);

  return (
    <>
      <Link href="/admin/destinations" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to destinations
      </Link>
      <PageHeader
        title={parent ? `New sub destination` : "New destination"}
        subtitle={
          parent
            ? `Add a sub destination under ${parent.name}. It stays hidden from the public Destinations page.`
            : "Add a destination, or a sub destination under a main destination."
        }
      />
      <DestinationForm
        mode="create"
        parents={parents}
        initial={{ name: "", slug: "", region: "", description: "", intro: "", ctaText: "", ctaDescription: "", title: "", highlights: [], heroImage: "", image: "", parentId, sortOrder: "0", active: true }}
      />
    </>
  );
}
