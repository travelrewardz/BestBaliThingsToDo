"use client";

import { useBookingFlow } from "@/components/BookingFlow";
import { formatMoney } from "@/lib/money";

export type TransferRouteDisplay = {
  fromName: string;
  toName: string;
  departTimes: string[];
  transferType: string;
  durationMinutes: number;
  currency: string;
  priceAdultCents: number;
  priceChildCents: number;
  tiers: { vehicleType: string; passengersWithLuggage: number; passengersNoLuggage: number; priceCents: number }[];
};

export function TransferRoutes({ routes }: { routes: TransferRouteDisplay[] }) {
  const { checked } = useBookingFlow();
  if (!checked || routes.length === 0) return null;

  return (
    <section
      id="transfer-routes"
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      aria-label="Transfer routes and prices"
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">
        Available routes
      </p>
      <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-900">
        Route &amp; price options
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        Choose a route and vehicle to see the price for your trip.
      </p>

      <div className="mt-5 space-y-5">
        {routes.map((r, i) => (
          <div key={i} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {r.fromName} → {r.toName}
              </h3>
              <span className="text-xs text-slate-500">
                {r.durationMinutes} min · {r.transferType.replace("_", " ")}
              </span>
            </div>
            {r.departTimes.length > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                Departures: {r.departTimes.join(", ")}
              </p>
            )}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-3">Vehicle</th>
                    <th className="py-2 pr-3">With luggage</th>
                    <th className="py-2 pr-3">No luggage</th>
                    <th className="py-2 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.tiers.map((t, j) => (
                    <tr key={j}>
                      <td className="py-2 pr-3 font-semibold text-slate-800">
                        {t.vehicleType}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">
                        {t.passengersWithLuggage} pax
                      </td>
                      <td className="py-2 pr-3 text-slate-600">
                        {t.passengersNoLuggage} pax
                      </td>
                      <td className="py-2 text-right font-bold text-brand-700">
                        {formatMoney(t.priceCents, r.currency)}
                      </td>
                    </tr>
                  ))}
                  {r.tiers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-2 text-slate-500">
                        From {formatMoney(r.priceAdultCents, r.currency)} per vehicle
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}