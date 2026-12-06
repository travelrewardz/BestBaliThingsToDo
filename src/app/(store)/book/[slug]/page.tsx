import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { formatDuration, parseStringList } from "@/lib/tours";
import { mdToHtml } from "@/lib/md";
import { BookingPage } from "@/components/BookingPage";
import { isPerPersonType } from "@/lib/transfer-schema";

export const dynamic = "force-dynamic";

/** "YYYY-MM-DD" for today + n days (UTC, the tour-date key). */
function isoShift(daysAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

async function loadTour(slug: string) {
  return prisma.product.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      supplier: { select: { companyName: true } },
      media: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
      options: {
        where: { active: true },
        orderBy: [{ startTime: "asc" }, { sortOrder: "asc" }],
        include: {
          tiers: { orderBy: { sortOrder: "asc" } },
          questions: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tour = await prisma.product.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: { name: true },
  });
  return {
    title: tour ? `Book ${tour.name}` : "Book a tour",
    robots: { index: false },
  };
}

function text(v: string | string[] | undefined): string | undefined {
  const value = Array.isArray(v) ? v[0] : v;
  return value && value.trim() ? value.trim() : undefined;
}

function count(v: string | string[] | undefined): number | undefined {
  const value = Number(text(v));
  return Number.isInteger(value) && value >= 0 ? value : undefined;
}

export default async function BookTourPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const requestedDate = text(query.date);
  const initialDate =
    requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : undefined;
  const [tour, user] = await Promise.all([loadTour(slug), getSessionUser()]);
  if (!tour) notFound();

  // Only a customer account is linked to the booking. Staff accounts (admin,
  // supplier) can still book — they go through the guest flow, so the booking
  // is never attached to a staff account.
  const customer = user?.role === "CUSTOMER" ? { name: user.name, email: user.email } : null;

  return (
    <BookingPage
      productId={tour.id}
      slug={tour.slug}
      name={tour.name}
      supplierName={tour.supplier.companyName}
      location={tour.location || null}
      meetingPoint={tour.meetingPoint || null}
      durationLabel={formatDuration(tour)}
      image={tour.media[0]?.url ?? null}
      currency={tour.currency}
      freeCancellation={tour.freeCancellation}
      importantInfoHtml={tour.importantInfo ? mdToHtml(tour.importantInfo) : null}
      minParticipants={tour.minParticipants}
      maxParticipants={tour.maxParticipants}
      tourType={tour.tourType}
      perVehicle={
        tour.serviceKind === "TRANSFER" && !isPerPersonType(tour.transferType)
      }
      basePrices={{
        adult: tour.priceAdultCents,
        child: tour.priceChildCents,
        infant: tour.priceInfantCents,
      }}
      options={tour.options.map((o) => ({
        id: o.id,
        name: o.name,
        startTime: o.startTime,
        priceAdultCents: o.priceAdultCents,
        priceChildCents: o.priceChildCents,
        priceInfantCents: o.priceInfantCents,
        tiers: o.tiers.map((t) => ({
          minPax: t.minPax,
          maxPax: t.maxPax,
          priceCents: t.priceCents,
        })),
        questions: o.questions.map((q) => ({
          id: q.id,
          label: q.label,
          type: q.type as "READ_ONLY" | "TEXT" | "SELECT",
          remark: q.remark,
          choices: parseStringList(q.choices),
          required: q.required,
        })),
      }))}
      minDate={isoShift(Math.ceil(tour.bookingCutoffHours / 24))}
      maxDate={isoShift(tour.maxAdvanceDays)}
      customer={customer}
      initialDate={initialDate}
      initialAdults={count(query.adults)}
      initialChildren={count(query.children)}
      initialInfants={count(query.infants)}
      initialOptionId={text(query.option)}
    />
  );
}
