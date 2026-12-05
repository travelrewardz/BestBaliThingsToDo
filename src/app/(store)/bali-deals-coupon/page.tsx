import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { buildMetadata } from "@/lib/seo";
import { formatMoney } from "@/lib/money";
import { getSessionUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Bali Deals & Coupon Codes",
  description:
    "Live Bali deals and coupon codes — percentage and fixed discounts, early-bird and last-minute offers you can use at checkout.",
  path: "/bali-deals-coupon",
});

function discountLabel(c: { type: string; value: number }) {
  return c.type === "PERCENT" ? `${c.value}% off` : `${formatMoney(c.value)} off`;
}

export default async function BaliDealsCouponPage() {
  const now = new Date();
  // Deals and coupon codes are a member benefit; guests book at list price.
  const user = await getSessionUser();
  const canUseDeals = user?.role === "CUSTOMER";
  const [coupons, promotions] = await Promise.all([
    prisma.coupon.findMany({
      where: {
        active: true,
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: now } }] },
          { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        ],
      },
      orderBy: [{ endDate: "asc" }, { code: "asc" }],
    }),
    prisma.promotion.findMany({
      where: { active: true },
      orderBy: [{ discountBps: "desc" }],
    }),
  ]);

  return (
    <>
      <section className="bg-brand-900">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <nav className="text-xs font-semibold text-brand-200" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <span className="mx-2 text-brand-400">/</span>
            <span className="text-white">Deals</span>
          </nav>
          <h1 className="mt-3 font-display text-3xl font-bold text-white md:text-4xl">
            🎟 Deals & coupon codes
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-brand-100 md:text-base">
            Apply a coupon code at checkout, or let an automatic promotion apply
            itself when your dates qualify.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="text-xl font-bold text-slate-900">Coupon codes</h2>
        {!canUseDeals ? (
          <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50 p-6 sm:p-8">
            <p className="font-display text-lg font-bold text-slate-900">
              Coupon codes are for members
            </p>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Sign in or create a free account to reveal the live coupon codes and use them at
              checkout. Anyone can still book any tour as a guest at the regular price.
            </p>
            <ButtonLink href="/login?next=/bali-deals-coupon" variant="dark" className="mt-4">
              Sign in to use deals
            </ButtonLink>
          </div>
        ) : coupons.length > 0 ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {coupons.map((c) => (
              <article
                key={c.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <span className="w-fit rounded-lg bg-brand-900 px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-white">
                  {c.code}
                </span>
                <p className="mt-3 font-display text-lg font-bold text-slate-900">
                  {discountLabel(c)}
                </p>
                {c.description && (
                  <p className="mt-1 text-sm text-slate-500">{c.description}</p>
                )}
                <ul className="mt-3 space-y-1 text-xs text-slate-500">
                  {c.minBookingCents !== null && (
                    <li>Minimum spend {formatMoney(c.minBookingCents)}</li>
                  )}
                  {c.maxDiscountCents !== null && (
                    <li>Maximum discount {formatMoney(c.maxDiscountCents)}</li>
                  )}
                  {c.endDate && (
                    <li>Ends {c.endDate.toISOString().slice(0, 10)}</li>
                  )}
                  {c.usageLimit !== null && (
                    <li>
                      {Math.max(0, c.usageLimit - c.usedCount)} of {c.usageLimit} claims
                      left
                    </li>
                  )}
                </ul>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
            No coupon codes are live right now — check back soon.
          </p>
        )}

        {canUseDeals && promotions.length > 0 && (
          <>
            <h2 className="mt-12 text-xl font-bold text-slate-900">
              Automatic promotions
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {promotions.map((p) => (
                <article
                  key={p.id}
                  className="rounded-2xl border border-slate-200 bg-sand-50 p-5"
                >
                  <p className="font-display text-lg font-bold text-slate-900">
                    {Math.round(p.discountBps / 100)}% off
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-600">{p.name}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {p.leadDaysMin !== null
                      ? `Book at least ${p.leadDaysMin} days ahead.`
                      : p.leadDaysMax !== null
                        ? `Book within ${p.leadDaysMax} days of departure.`
                        : "Applies automatically when your dates qualify."}
                  </p>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
