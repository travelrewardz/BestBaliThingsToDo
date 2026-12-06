import { handle, jsonOk, ApiError, parseJson, requireApiUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { slugify } from "@/lib/tour-schema";
import { z } from "zod";

export const destinationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(80).optional().transform((v) => (v ? v : undefined)),
  region: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  intro: z.string().trim().max(4000).optional(),
  ctaText: z.string().trim().max(200).optional(),
  ctaDescription: z.string().trim().max(2000).optional(),
  title: z.string().trim().max(200).optional(),
  highlights: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(1000).optional().default(""),
      })
    )
    .max(4)
    .optional()
    .default([]),
  heroImage: z.string().trim().max(500).optional(),
  image: z.string().trim().max(500).optional(),
  // Root group destinations are name-only: no page, no tours, used only to
  // group sub-destinations in the supplier transfer form.
  isGroup: z.boolean().default(false),
  parentId: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v ? v : undefined)),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  active: z.boolean().default(true),
});

const orNull = (v: string | undefined) => (v ? v : null);

/** Validates an optional parent: it must be a root (group) destination. */
export async function resolveDestinationParent(
  parentId: string | undefined,
  selfId?: string
): Promise<string | null> {
  if (!parentId) return null;
  if (parentId === selfId) {
    throw new ApiError(400, "A destination cannot be its own parent.", "validation");
  }
  const parent = await prisma.destination.findUnique({
    where: { id: parentId },
    select: { id: true, isGroup: true, parentId: true },
  });
  if (!parent) throw new ApiError(400, "Parent destination not found.", "validation");
  if (!parent.isGroup) {
    throw new ApiError(400, "Only a root destination can be used as a parent.", "validation");
  }
  if (parent.parentId) {
    throw new ApiError(400, "Root destinations cannot be nested.", "validation");
  }
  return parent.id;
}

export async function uniqueDestinationSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base);
  let slug = root;
  for (let i = 2; ; i++) {
    const found = await prisma.destination.findUnique({ where: { slug }, select: { id: true } });
    if (!found || found.id === excludeId) break;
    slug = `${root}-${i}`.slice(0, 70);
  }
  return slug;
}

/** POST /api/admin/destinations — create a destination. */
export async function POST(req: Request) {
  return handle(req, async (req) => {
    const user = await requireApiUser(req, { roles: ["ADMIN"] });
    const body = await parseJson(req, destinationSchema);
    const slug = await uniqueDestinationSlug(body.slug ?? body.name);

    const destination = await prisma.destination.create({
      data: {
        name: body.name,
        slug,
        region: orNull(body.region),
        description: orNull(body.description),
        intro: orNull(body.intro),
        ctaText: orNull(body.ctaText),
        ctaDescription: orNull(body.ctaDescription),
        title: orNull(body.title),
        highlights: JSON.stringify(body.highlights ?? []),
        heroImage: orNull(body.heroImage),
        image: orNull(body.image),
        isGroup: body.isGroup,
        parentId: body.isGroup ? null : await resolveDestinationParent(body.parentId),
        sortOrder: body.sortOrder,
        active: body.active,
      },
      select: { id: true, name: true, slug: true },
    });

    await audit({
      user,
      action: "admin.destination.create",
      entityType: "Destination",
      entityId: destination.id,
      summary: `${user.name} created destination "${destination.name}".`,
    });

    return jsonOk({ destination }, { status: 201 });
  });
}
