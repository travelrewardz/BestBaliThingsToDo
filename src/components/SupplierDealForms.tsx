"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { PROMOTION_TYPES } from "@/lib/deal-schema";
import { parseMoneyInput } from "@/lib/money";

/**
 * Supplier deal builder: a coupon code customers type at checkout, and an
 * automatic promotion applied when the booking dates qualify.
 */
export function SupplierDealForms() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"coupon" | "promotion" | null>(null);

  // Coupon
  const [code, setCode] = useState("");
  const [couponDescription, setCouponDescription] = useState("");
  const [couponType, setCouponType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [couponValue, setCouponValue] = useState("");
  const [minSpend, setMinSpend] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [endDate, setEndDate] = useState("");
  const [usageLimit, setUsageLimit] = useState("");

  // Promotion
  const [promoName, setPromoName] = useState("");
  const [promoType, setPromoType] = useState("SEASONAL");
  const [discountPercent, setDiscountPercent] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [leadDaysMin, setLeadDaysMin] = useState("");
  const [leadDaysMax, setLeadDaysMax] = useState("");

  async function post(kind: "COUPON" | "PROMOTION", body: Record<string, unknown>) {
    setError(null);
    setBusy(kind === "COUPON" ? "coupon" : "promotion");
    try {
      const res = await fetch("/api/supplier/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ...body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not create this deal.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Network error. Please try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    const ok = await post("COUPON", {
      code,
      description: couponDescription || undefined,
      type: couponType,
      value: couponType === "PERCENT" ? Number(couponValue) : parseMoneyInput(couponValue),
      minBookingCents: minSpend ? parseMoneyInput(minSpend) : undefined,
      maxDiscountCents: maxDiscount ? parseMoneyInput(maxDiscount) : undefined,
      endDate: endDate || undefined,
      usageLimit: usageLimit ? Number(usageLimit) : undefined,
      perUserLimit: 1,
    });
    if (ok) {
      setCode("");
      setCouponDescription("");
      setCouponValue("");
      setMinSpend("");
      setMaxDiscount("");
      setEndDate("");
      setUsageLimit("");
    }
  }

  async function createPromotion(e: React.FormEvent) {
    e.preventDefault();
    const ok = await post("PROMOTION", {
      name: promoName,
      type: promoType,
      discountPercent: Number(discountPercent),
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      leadDaysMin: leadDaysMin ? Number(leadDaysMin) : undefined,
      leadDaysMax: leadDaysMax ? Number(leadDaysMax) : undefined,
    });
    if (ok) {
      setPromoName("");
      setDiscountPercent("");
      setDateFrom("");
      setDateTo("");
      setLeadDaysMin("");
      setLeadDaysMax("");
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="error">{error}</Alert>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">New coupon code</h2>
        <p className="mt-1 text-sm text-slate-500">
          Customers type this code at checkout. It only applies to your own tours and transfers.
        </p>
        <form className="mt-4 space-y-4" onSubmit={createCoupon}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Code" required htmlFor="coupon-code">
              <Input
                id="coupon-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="UBUD10"
              />
            </Field>
            <Field label="Discount type" required htmlFor="coupon-type">
              <Select
                id="coupon-type"
                value={couponType}
                onChange={(e) => setCouponType(e.target.value as "PERCENT" | "FIXED")}
              >
                <option value="PERCENT">Percent off</option>
                <option value="FIXED">Fixed amount off</option>
              </Select>
            </Field>
            <Field
              label={couponType === "PERCENT" ? "Percent off" : "Amount off"}
              required
              htmlFor="coupon-value"
            >
              <Input
                id="coupon-value"
                inputMode="decimal"
                value={couponValue}
                onChange={(e) => setCouponValue(e.target.value)}
                placeholder={couponType === "PERCENT" ? "10" : "50000"}
              />
            </Field>
          </div>
          <Field label="Description" htmlFor="coupon-description">
            <Input
              id="coupon-description"
              value={couponDescription}
              onChange={(e) => setCouponDescription(e.target.value)}
              placeholder="10% off any day trip booked this month"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Minimum spend" htmlFor="coupon-min">
              <Input
                id="coupon-min"
                inputMode="decimal"
                value={minSpend}
                onChange={(e) => setMinSpend(e.target.value)}
                placeholder="Optional"
              />
            </Field>
            <Field label="Max discount" htmlFor="coupon-max">
              <Input
                id="coupon-max"
                inputMode="decimal"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
                placeholder="Optional"
              />
            </Field>
            <Field label="Ends" htmlFor="coupon-end">
              <Input
                id="coupon-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Field>
            <Field label="Usage limit" htmlFor="coupon-limit">
              <Input
                id="coupon-limit"
                type="number"
                min={1}
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                placeholder="Unlimited"
              />
            </Field>
          </div>
          <Button type="submit" variant="dark" disabled={busy !== null}>
            {busy === "coupon" ? "Creating…" : "Create coupon"}
          </Button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">New promotion</h2>
        <p className="mt-1 text-sm text-slate-500">
          Applied automatically at checkout when a booking qualifies — no code needed.
        </p>
        <form className="mt-4 space-y-4" onSubmit={createPromotion}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Promotion name" required htmlFor="promo-name">
              <Input
                id="promo-name"
                value={promoName}
                onChange={(e) => setPromoName(e.target.value)}
                placeholder="Early bird — book 30 days ahead"
              />
            </Field>
            <Field label="Type" htmlFor="promo-type">
              <Select id="promo-type" value={promoType} onChange={(e) => setPromoType(e.target.value)}>
                {PROMOTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Discount (%)" required htmlFor="promo-discount">
              <Input
                id="promo-discount"
                type="number"
                min={1}
                max={90}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                placeholder="15"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Valid from" htmlFor="promo-from">
              <Input
                id="promo-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </Field>
            <Field label="Valid until" htmlFor="promo-to">
              <Input
                id="promo-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </Field>
            <Field label="Min. days ahead" hint="Early bird" htmlFor="promo-lead-min">
              <Input
                id="promo-lead-min"
                type="number"
                min={0}
                value={leadDaysMin}
                onChange={(e) => setLeadDaysMin(e.target.value)}
                placeholder="Optional"
              />
            </Field>
            <Field label="Max. days ahead" hint="Last minute" htmlFor="promo-lead-max">
              <Input
                id="promo-lead-max"
                type="number"
                min={0}
                value={leadDaysMax}
                onChange={(e) => setLeadDaysMax(e.target.value)}
                placeholder="Optional"
              />
            </Field>
          </div>
          <Button type="submit" variant="dark" disabled={busy !== null}>
            {busy === "promotion" ? "Creating…" : "Create promotion"}
          </Button>
        </form>
      </section>
    </div>
  );
}

/** Pause / activate / delete controls for one deal row. */
export function SupplierDealActions({
  dealId,
  kind,
  active,
}: {
  dealId: string;
  kind: "COUPON" | "PROMOTION";
  active: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/supplier/deals/${dealId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, active: !active }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not update this deal.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this deal? This cannot be undone.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/supplier/deals/${dealId}?kind=${kind}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not delete this deal.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-50"
          disabled={busy}
          onClick={() => void toggle()}
        >
          {active ? "Pause" : "Activate"}
        </button>
        <button
          type="button"
          aria-label="Delete deal"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:border-red-300 disabled:opacity-50"
          disabled={busy}
          onClick={() => void remove()}
        >
          Delete
        </button>
      </div>
      {error && <p className="max-w-56 text-right text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
