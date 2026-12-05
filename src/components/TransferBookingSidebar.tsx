"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { isPerPersonType } from "@/lib/transfer-schema";
import { useBookingFlow } from "@/components/BookingFlow";
import type { TransferRouteDisplay } from "@/components/TransferRoutes";

export function TransferBookingSidebar({
  slug,
  name,
  currency,
  routes,
}: {
  slug: string;
  name: string;
  currency: string;
  routes: TransferRouteDisplay[];
}) {
  const { setChecked, date, setDate, minDate, maxDate } = useBookingFlow();
  const [routeIdx, setRouteIdx] = useState(0);
  const [vehicleIdx, setVehicleIdx] = useState(0);
  const [departTime, setDepartTime] = useState(routes[0]?.departTimes[0] ?? "");
  const [passengers, setPassengers] = useState(1);

  const safeRouteIdx = routes.length ? Math.min(routeIdx, routes.length - 1) : 0;
  const route = routes[safeRouteIdx];
  const tiers = route?.tiers ?? [];
  const safeVehicleIdx = tiers.length ? Math.min(vehicleIdx, tiers.length - 1) : 0;
  const vehicle = tiers.length > 0 ? tiers[safeVehicleIdx] : null;
  const unitPrice = vehicle ? vehicle.priceCents : route?.priceAdultCents ?? 0;
  const perPerson = isPerPersonType(route?.transferType);
  const totalPrice = perPerson ? unitPrice * Math.max(1, passengers) : unitPrice;

  const allPrices = routes.flatMap((r) =>
    r.tiers.length > 0 ? r.tiers.map((t) => t.priceCents) : [r.priceAdultCents]
  );
  const fromPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;

  const bookHref = `/book/${slug}?date=${encodeURIComponent(date)}&adults=${Math.max(1, passengers)}`;

  function book() {
    setChecked(true);
    const width = 1040;
    const height = 820;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
    const win = window.open(
      bookHref,
      `booking-${slug}`,
      `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    if (win) win.focus();
  }

  if (!route) {
    return (
      <aside className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <p className="text-sm text-slate-500">No routes available.</p>
      </aside>
    );
  }

  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Price from</p>
      <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
        {formatMoney(fromPrice, currency)}
        <span className="ml-1 text-sm font-normal text-slate-500">
          {perPerson ? "per person" : "per vehicle"}
        </span>
      </p>

      <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
        <div>
          <label htmlFor="tr-date" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700">
            Travel date<span className="text-red-500"> *</span>
          </label>
          <input
            id="tr-date"
            type="date"
            value={date}
            min={minDate}
            max={maxDate}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="tr-route" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700">
            Select route
          </label>
          <select
            id="tr-route"
            value={safeRouteIdx}
            onChange={(e) => {
              const idx = Number(e.target.value);
              setRouteIdx(idx);
              setVehicleIdx(0);
              setDepartTime(routes[idx]?.departTimes[0] ?? "");
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {routes.map((r, i) => (
              <option key={i} value={i}>
                {r.fromName} → {r.toName}
              </option>
            ))}
          </select>
        </div>

        {route.departTimes.length > 0 && (
          <div>
            <label htmlFor="tr-depart-time" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700">
              Select depart time
            </label>
            <select
              id="tr-depart-time"
              value={route.departTimes.includes(departTime) ? departTime : route.departTimes[0]}
              onChange={(e) => setDepartTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {route.departTimes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        )}

        {tiers.length > 0 && (
          <div>
            <label htmlFor="tr-vehicle" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700">
              Select vehicle
            </label>
            <select
              id="tr-vehicle"
              value={safeVehicleIdx}
              onChange={(e) => setVehicleIdx(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {tiers.map((t, i) => (
                <option key={i} value={i}>
                  {t.vehicleType} — {t.passengersWithLuggage} pax (luggage), {t.passengersNoLuggage} pax (no luggage)
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="tr-pax" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700">
            Passengers
          </label>
          <input
            id="tr-pax"
            type="number"
            min={1}
            max={60}
            value={passengers}
            onChange={(e) => setPassengers(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          {vehicle && passengers > vehicle.passengersWithLuggage && (
            <p className="mt-1 text-xs text-amber-600">
              Selected vehicle carries max {vehicle.passengersWithLuggage} with luggage.
            </p>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">Price</span>
            <span className="font-bold text-brand-700">{formatMoney(totalPrice, route.currency)}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {departTime ? `${departTime} · ` : ""}
            {perPerson ? `${passengers} × ${formatMoney(unitPrice, route.currency)}` : "Per vehicle"}
            {" · "}{route.durationMinutes} min
          </p>
        </div>
      </div>

      <Button
        className="mt-4 w-full uppercase tracking-wide"
        size="lg"
        onClick={book}
      >
        Book now
      </Button>
      <p className="mt-2.5 text-center text-xs text-slate-400">Payment after confirmation</p>

      {/* Mobile sticky bottom action bar */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white p-3 shadow-lg lg:hidden">
        <Button className="w-full uppercase tracking-wide" size="lg" onClick={book}>
          Book now · {formatMoney(totalPrice, route.currency)}
        </Button>
      </div>

      <ul className="mt-4 space-y-1 text-xs text-slate-500">
        <li>🔒 Secure booking — you only pay after choosing a payment method</li>
        <li>⚡ Instant confirmation on most transfers</li>
        <li>🗓️ Free cancellation on eligible transfers</li>
      </ul>
      <p className="mt-2 truncate text-xs text-slate-400" title={name}>{name}</p>
    </aside>
  );
}

