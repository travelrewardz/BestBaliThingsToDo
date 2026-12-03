import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { Badge, EmptyState } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireSupplierPanel } from "@/lib/supplier";
import { PROMOTION_TYPES } from "@/lib/deal-schema";
import { SupplierDealForms, SupplierDealActions } from "@/components/SupplierDealForms";

export const metadata: Metadata = { title: "Deals" };

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export default async function SupplierDealsPage() {
  const { supplier } = await requireSupplierPanel();

  const [coupons, promotions] = await Promise.all([
    prisma.coupon.findMany({
      where: { supplierIds: { contains: supplier.id } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.promotion.findMany({
      where: { supplierIds: { contains: supplier.id } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <>
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Marketing</p>
        <h1 className="font-display text-3xl font-bold text-slate-900">Deals & coupons</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Create a coupon code customers type at checkout, or an automatic promotion that applies when
          the booking dates qualify. Live deals appear on <strong>/bali-deals-coupon</strong>.
        </p>
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-slate-900">Your coupon codes</h2>
        {coupons.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No coupon codes yet"
              message="Create one below — it only applies to your own tours and transfers."
              icon="🎟"
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {coupons.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-brand-900 px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-white">
                      {c.code}
                    </span>
                    <Badge tone={c.active ? "green" : "neutral"}>{c.active ? "Active" : "Paused"}</Badge>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-800">
                    {c.type === "PERCENT" ? `${c.value}% off` : `${formatMoney(c.value)} off`}
                  </p>
                  {c.description && <p className="text-sm text-slate-500">{c.description}</p>}
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      c.minBookingCents !== null ? `Min spend ${formatMoney(c.minBookingCents)}` : null,
                      c.endDate ? `Ends ${day(c.endDate)}` : null,
                      c.usageLimit !== null ? `${c.usedCount}/${c.usageLimit} used` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No restrictions"}
                  </p>
                </div>
                <SupplierDealActions dealId={c.id} kind="COUPON" active={c.active} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold text-slate-900">Your promotions</h2>
        {promotions.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No promotions yet"
              message="Automatic promotions apply without a code — great for early-bird and last-minute offers."
              icon="🏷"
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {promotions.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-slate-900">{p.name}</span>
                    <Badge tone={p.active ? "green" : "neutral"}>{p.active ? "Active" : "Paused"}</Badge>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-700">
                    {Math.round(p.discountBps / 100)}% off ·{" "}
                    {PROMOTION_TYPES.find((t) => t.value === p.type)?.label ?? p.type}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      p.dateFrom ? `From ${day(p.dateFrom)}` : null,
                      p.dateTo ? `Until ${day(p.dateTo)}` : null,
                      p.leadDaysMin !== null ? `Book ${p.leadDaysMin}+ days ahead` : null,
                      p.leadDaysMax !== null ? `Book within ${p.leadDaysMax} days` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Always on"}
                  </p>
                </div>
                <SupplierDealActions dealId={p.id} kind="PROMOTION" active={p.active} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-10">
        <SupplierDealForms />
      </div>
    </>
  );
}
