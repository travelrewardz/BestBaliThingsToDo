import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { parseStringList } from "@/lib/tours";
import { Badge, ButtonLink } from "@/components/ui";
import { DataTable, PageHeader, type Column } from "@/components/admin/DataTable";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata: Metadata = { title: "Destinations" };

type DestRow = Awaited<ReturnType<typeof load>>["destinations"][number];
type DestListRow = DestRow & { depth: number };
type CatRow = Awaited<ReturnType<typeof load>>["categories"][number];

async function load() {
  const [destinations, categories, products] = await Promise.all([
    prisma.destination.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        region: true,
        description: true,
        intro: true,
        ctaText: true,
        ctaDescription: true,
        title: true,
        highlights: true,
        heroImage: true,
        image: true,
        parentId: true,
        sortOrder: true,
        active: true,
        _count: { select: { products: true, children: true } },
      },
    }),
    prisma.category.findMany({
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        kind: true,
        description: true,
        image: true,
        icon: true,
        sortOrder: true,
        active: true,
      },
    }),
    prisma.product.findMany({
      select: { id: true, categoryId: true, categoryLinks: true },
    }),
  ]);

  // Tours can belong to several categories at once (`categoryLinks`), while the
  // legacy `categoryId` relation only holds the first one — count both.
  const tourCountByCategory = new Map<string, number>();
  for (const p of products) {
    const ids = new Set(parseStringList(p.categoryLinks));
    if (p.categoryId) ids.add(p.categoryId);
    for (const id of ids) tourCountByCategory.set(id, (tourCountByCategory.get(id) ?? 0) + 1);
  }

  return {
    destinations,
    categories: categories.map((c) => ({ ...c, tourCount: tourCountByCategory.get(c.id) ?? 0 })),
  };
}

/** Payload for the activate/deactivate toggle (the PATCH expects the full object). */
const toggleBody = (d: DestRow, active: boolean) => ({
  name: d.name,
  slug: d.slug,
  region: d.region ?? undefined,
  description: d.description ?? undefined,
  intro: d.intro ?? undefined,
  ctaText: d.ctaText ?? undefined,
  ctaDescription: d.ctaDescription ?? undefined,
  title: d.title ?? undefined,
  highlights: (() => {
    try {
      const arr = JSON.parse(d.highlights ?? "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  })(),
  heroImage: d.heroImage ?? undefined,
  image: d.image ?? undefined,
  parentId: d.parentId ?? undefined,
  sortOrder: d.sortOrder,
  active,
});

/** Payload for the category activate/deactivate toggle. */
const catToggleBody = (c: CatRow, active: boolean) => ({
  name: c.name,
  kind: c.kind === "ACTIVITY" ? "ACTIVITY" : "CATEGORY",
  description: c.description ?? undefined,
  image: c.image ?? undefined,
  icon: c.icon ?? undefined,
  sortOrder: c.sortOrder,
  active,
});

export default async function AdminDestinationsPage() {
  const { destinations, categories } = await load();

  // Main destinations first, each followed by its sub destinations, then the
  // remaining top-level destinations. Mirrors the transfer form grouping.
  const mainIds = new Set(
    destinations.map((d) => d.parentId).filter((id): id is string => Boolean(id))
  );
  const rows: DestListRow[] = [];
  for (const main of destinations.filter((d) => mainIds.has(d.id))) {
    rows.push({ ...main, depth: 0 });
    for (const child of destinations.filter((d) => d.parentId === main.id)) {
      rows.push({ ...child, depth: 1 });
    }
  }
  for (const d of destinations) {
    if (mainIds.has(d.id) || d.parentId) continue;
    rows.push({ ...d, depth: 0 });
  }

  const columns: Column<DestListRow>[] = [
    {
      key: "name",
      header: "Destination",
      render: (d) => (
        <span className="min-w-0" style={{ paddingLeft: d.depth * 20 }}>
          <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {d.depth > 0 && <span className="text-slate-300">↳</span>}
            {d.name}
            {d._count.children > 0 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Main destination
              </span>
            )}
            {d.depth > 0 && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                Sub destination
              </span>
            )}
          </span>
          <span className="block font-mono text-xs text-slate-400">/{d.slug}</span>
        </span>
      ),
    },
    { key: "region", header: "Region", render: (d) => <span className="text-slate-600">{d.region || "—"}</span> },
    { key: "tours", header: "Tours", render: (d) => <span className="font-semibold text-slate-800">{d._count.products}</span> },
    { key: "order", header: "Order", render: (d) => <span className="text-slate-600">{d.sortOrder}</span> },
    {
      key: "status",
      header: "Status",
      render: (d) => <Badge tone={d.active ? "green" : "neutral"}>{d.active ? "Active" : "Inactive"}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-px whitespace-nowrap",
      render: (d) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <ButtonLink href={`/admin/destinations/${d.id}/edit`} variant="outline" size="sm">
            Edit
          </ButtonLink>
          {d.depth === 0 && (
            <ButtonLink href={`/admin/destinations/new?parent=${d.id}`} variant="ghost" size="sm">
              + Sub destination
            </ButtonLink>
          )}
          <ActionButton
            endpoint={`/api/admin/destinations/${d.id}`}
            method="PATCH"
            body={toggleBody(d, !d.active)}
            label={d.active ? "Deactivate" : "Activate"}
          />
          {d._count.products === 0 && d._count.children === 0 && (
            <ActionButton
              endpoint={`/api/admin/destinations/${d.id}`}
              method="DELETE"
              label="Delete"
              variant="danger"
              confirm={`Delete destination “${d.name}”?`}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Destinations"
        subtitle={`${destinations.length} destination${destinations.length === 1 ? "" : "s"} · ${categories.length} categories · Sub destinations stay hidden from the public site and are used in supplier transfers`}
        actions={
          <ButtonLink href="/admin/destinations/new" variant="dark">
            + New destination
          </ButtonLink>
        }
      />

      <DataTable columns={columns} rows={rows} rowKey={(d) => d.id} emptyTitle="No destinations yet" emptyMessage="Create your first destination." />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Categories</h2>
            <p className="text-xs text-slate-500">
              Suppliers can add a category straight from the tour form — it lands here for you to review.
            </p>
          </div>
          <ButtonLink href="/admin/destinations/categories/new" variant="outline" size="sm">
            + New category
          </ButtonLink>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Category</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Kind</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Tours</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Status</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.length === 0 && (
                <tr><td className="px-4 py-4 text-slate-400" colSpan={5}>No categories yet.</td></tr>
              )}
              {categories.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-slate-900">
                      {c.icon ? `${c.icon} ` : ""}
                      {c.name}
                    </span>
                    <span className="block font-mono text-xs text-slate-400">/{c.slug}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.kind}</td>
                  <td className="px-4 py-3 text-slate-800">{c.tourCount}</td>
                  <td className="px-4 py-3"><Badge tone={c.active ? "green" : "neutral"}>{c.active ? "Active" : "Inactive"}</Badge></td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ButtonLink href={`/admin/destinations/categories/${c.id}/edit`} variant="outline" size="sm">
                        Edit
                      </ButtonLink>
                      <ActionButton
                        endpoint={`/api/admin/categories/${c.id}`}
                        method="PATCH"
                        body={catToggleBody(c, !c.active)}
                        label={c.active ? "Deactivate" : "Activate"}
                      />
                      {c.tourCount === 0 && (
                        <ActionButton
                          endpoint={`/api/admin/categories/${c.id}`}
                          method="DELETE"
                          label="Delete"
                          variant="danger"
                          confirm={`Delete category “${c.name}”?`}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
