import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/admin/DataTable";
import { DestinationForm } from "@/components/admin/DestinationForm";

export const metadata: Metadata = { title: "New destination" };

export default async function NewDestinationPage() {
  const parents = await prisma.destination.findMany({
    where: { isGroup: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  return (
    <>
      <Link href="/admin/destinations" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to destinations
      </Link>
      <PageHeader title="New destination" subtitle="Add a place travelers can browse, or a root group for the transfer form." />
      <DestinationForm
        mode="create"
        parents={parents}
        initial={{ name: "", slug: "", region: "", description: "", intro: "", ctaText: "", ctaDescription: "", title: "", highlights: [], heroImage: "", image: "", isGroup: false, parentId: "", sortOrder: "0", active: true }}
      />
    </>
  );
}
