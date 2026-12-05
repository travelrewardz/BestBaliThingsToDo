"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { CHILD_AGE_HINT, INFANT_AGE_HINT, formatPackageDate, fromPrice, guestLabel } from "@/lib/package-options";
import { useBookingFlow } from "@/components/BookingFlow";

type OptionQuestion = {
  id: string;
  label: string;
  type: "READ_ONLY" | "TEXT" | "SELECT";
  remark: string | null;
  choices: string[];
  required: boolean;
};

type OptionRef = {
  id: string;
  name: string;
  startTime: string | null;
  priceAdultCents: number | null;
  priceChildCents: number | null;
  priceInfantCents: number | null;
  tiers?: { minPax: number; maxPax: number | null; priceCents: number }[] | null;
  questions?: OptionQuestion[];
};

type Quote = {
  price?: { adult: number; child: number; infant: number };
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  totalTravelers: number;
  discountReason?: string;
};

/** Compact −/＋ counter for child & infant counts under the main Guests stepper (age-based prices, so they need their own controls). */
function AgeStepper({
  label,
  hint,
  value,
  min,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  onChange: (v: number) => void;
}) {
  const btn =
    "grid h-7 w-7 place-items-center rounded-md text-lg font-bold text-slate-600 hover:bg-slate-200 disabled:pointer-events-none disabled:opacity-40";
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-xs font-semibold text-slate-600">
        {label} <span className="font-normal text-slate-400">· {hint}</span>
      </p>
      <div className="mt-1 flex items-center justify-between">
        <button
          type="button"
          aria-label={`Remove one ${label.toLowerCase()}`}
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className={btn}
        >
          −
        </button>
        <span className="text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          aria-label={`Add one ${label.toLowerCase()}`}
          onClick={() => onChange(Math.min(50, value + 1))}
          disabled={value >= 50}
          className={btn}
        >
          +
        </button>
      </div>
    </div>
  );
}

/** Sticky "book now" card on the tour page:
 * date + option + travellers → live price from /api/quote + seats from
 * /api/availability → "Book now" opens the booking page in a small popup
 * window (the tour page stays open behind it), carrying the chosen date, party
 * and selected package.
 *
 * Date/party/option live in the shared BookingFlowProvider so the package
 * cards under Highlights stay in sync. When the tour has pricing options the
 * first action is "Check availability", which reveals those cards.
 */
export function BookingWidget({
  productId,
  slug,
  name,
  currency,
  basePriceCents,
  priceAdultCents,
  minParticipants,
  maxParticipants,
  tourType,
  options,
}: {
  productId: string;
  slug: string;
  name: string;
  currency: string;
  basePriceCents: number;
  priceAdultCents: number;
  minParticipants: number;
  maxParticipants: number;
  tourType: string;
  options: OptionRef[];
}) {
  const {
    optionId,
    checked,
    setChecked,
    date,
    setDate,
    minDate,
    maxDate,
    adults,
    setAdults,
    children,
    setChildren,
    infants,
    setInfants,
  } = useBookingFlow();
  const [coupon, setCoupon] = useState("");
  const [user, setUser] = useState<{ name: string; email: string; role: string } | null>(null);

  const [quote, setQuote] = useState<Quote | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((data) => {
        if (!active) return;
        const me = data?.user;
        if (me) setUser({ name: me.name, email: me.email, role: me.role });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const adultsN = Math.max(1, Number(adults) || 1);
      const childrenN = Math.max(0, Number(children) || 0);
      const infantsN = Math.max(0, Number(infants) || 0);
      const payload = {
        productId,
        optionId: optionId || null,
        date,
        adults: adultsN,
        children: childrenN,
        infants: infantsN,
        couponCode: coupon.trim() || null,
      };
      Promise.all([
        fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        }).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) })),
        fetch(`/api/availability?productId=${encodeURIComponent(productId)}&date=${date}`, {
          signal: controller.signal,
        }).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) })),
      ])
        .then(([q, a]) => {
          if (controller.signal.aborted) return;
          if (q.ok && q.data?.quote) {
            setQuote(q.data.quote as Quote);
            setError(null);
          } else {
            setQuote(null);
            setError(q.data?.error?.message ?? null);
          }
          setRemaining(a.ok && typeof a.data?.remaining === "number" ? a.data.remaining : null);
          setLoading(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [productId, optionId, date, adults, children, infants, coupon]);

  const total = adultsN() + childrenN() + infantsN();
  function adultsN() {
    return Math.max(1, Number(adults) || 1);
  }
  function childrenN() {
    return Math.max(0, Number(children) || 0);
  }
  function infantsN() {
    return Math.max(0, Number(infants) || 0);
  }

  const overCapacity = tourType === "GROUP" && total > maxParticipants;
  // The minimum is measured in ADULTS — children (2–6) and infants (under 3)
  // are only added on top of it, so a family of 1 adult + 2 kids can't stand
  // in for a 2-adult minimum.
  const underMinimum = adultsN() < minParticipants;
  const soldOut = remaining !== null && remaining <= 0;
  // Tours with pricing options book through a selected package; the base price
  // is only a display fallback. "Check availability" only needs a valid date
  // and party (it's what reveals the packages), while "Book now" additionally
  // requires a selected package.
  const hasOptions = options.length > 0;
  const needsCheck = hasOptions && !checked;
  const baseValid =
    Boolean(date) &&
    !error &&
    !loading &&
    quote !== null &&
    !overCapacity &&
    !underMinimum &&
    !soldOut;
  const canCheck = baseValid;
  const canBook = baseValid && (!hasOptions || Boolean(optionId));

  // "Book now" opens the booking page in a small centered window so the customer keeps
  // this tour page open behind it. The chosen date, party and package ride
  // along in the URL, so the booking window opens on that exact option.
  const bookHref = `/book/${slug}?date=${encodeURIComponent(date)}&adults=${adultsN()}&children=${childrenN()}&infants=${infantsN()}${
    optionId ? `&option=${encodeURIComponent(optionId)}` : ""
  }`;

  const display = (cents: number) => formatMoney(cents, quote?.currency || currency);

  // The "from" headline is the cheapest price this tour can ever be booked at
  // — the lowest tier across its packages — and stays visible up front.
  const fromCents = useMemo(
    () =>
      hasOptions
        ? options.reduce(
            (min, o) => Math.min(min, fromPrice(o, basePriceCents)),
            Number.POSITIVE_INFINITY
          )
        : basePriceCents,
    [hasOptions, options, basePriceCents]
  );
  // The Subtotal/Total breakdown stays hidden until the customer picks a
  // package to book (tours without options book directly, so they show it).
  const showBreakdown = Boolean(quote) && (!hasOptions || Boolean(optionId));

  function checkAvailability() {
    setChecked(true);
  }

  // Opens the booking page in a small centered window so the customer keeps
  // this tour page open behind it. The chosen date, party and package ride
  // along in the URL, so the booking window opens on that exact option.
  function openBookingWindow() {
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

  return (
    <>
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">
            From
          </p>
          <p className="font-display text-2xl font-extrabold text-brand-800">
            {display(fromCents)}
            {priceAdultCents > fromCents && (
              <span className="ml-2 text-sm font-semibold text-slate-400 line-through">
                {display(priceAdultCents)}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            per adult · {guestLabel(total)}
          </p>
        </div>
        {loading && <span className="shrink-0 text-xs text-slate-400">Updating…</span>}
      </div>

      <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
        <div>
          <label
            htmlFor="bw-date"
            className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700"
          >
            Travel date<span className="text-red-500"> *</span>
          </label>
          <Input
            id="bw-date"
            type="date"
            value={date}
            min={minDate}
            max={maxDate}
            onChange={(e) => setDate(e.target.value)}
            required
          />
          {date && (
            <p className="mt-1 text-xs font-semibold text-brand-700">
              {formatPackageDate(date)}
            </p>
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-semibold uppercase tracking-wide text-slate-700">
            Guests
          </span>
          <div className="flex items-center justify-between rounded-xl border border-slate-300 px-2 py-1.5">
            <button
              type="button"
              aria-label="Remove one adult"
              onClick={() => setAdults(String(Math.max(minParticipants, adultsN() - 1)))}
              disabled={adultsN() <= minParticipants}
              className="grid h-9 w-9 place-items-center rounded-lg text-xl font-bold text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
            >
              −
            </button>
            <span className="text-sm font-bold text-slate-900">{guestLabel(total)}</span>
            <button
              type="button"
              aria-label="Add one adult"
              onClick={() => setAdults(String(Math.min(50, adultsN() + 1)))}
              disabled={adultsN() >= 50}
              className="grid h-9 w-9 place-items-center rounded-lg text-xl font-bold text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
            >
              +
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {adultsN()} adult{adultsN() === 1 ? "" : "s"}
            {childrenN() > 0 && ` · ${childrenN()} child${childrenN() === 1 ? "" : "ren"}`}
            {infantsN() > 0 && ` · ${infantsN()} infant${infantsN() === 1 ? "" : "s"}`}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <AgeStepper
              label="Children"
              hint={CHILD_AGE_HINT}
              value={childrenN()}
              min={0}
              onChange={(v) => setChildren(String(v))}
            />
            <AgeStepper
              label="Infants"
              hint={INFANT_AGE_HINT}
              value={infantsN()}
              min={0}
              onChange={(v) => setInfants(String(v))}
            />
          </div>
          {minParticipants > 1 && (
            <p className="mt-1.5 text-xs text-slate-500">
              Minimum {minParticipants} adult{minParticipants === 1 ? "" : "s"} — children and
              infants are added on top.
            </p>
          )}
        </div>

        <Field
          label="Coupon code"
          htmlFor="bw-coupon"
          hint={user ? "Optional" : "Members only — sign in to use a coupon code"}
        >
          <Input
            id="bw-coupon"
            value={user ? coupon : ""}
            onChange={(e) => setCoupon(e.target.value.toUpperCase())}
            placeholder={user ? "BALI10" : "Sign in to unlock"}
            disabled={!user}
          />
        </Field>
      </div>

      {remaining !== null && (
        <p className={`mt-3 text-xs font-semibold ${soldOut ? "text-red-600" : remaining <= 5 ? "text-amber-600" : "text-emerald-600"}`}>
          {soldOut ? "Fully booked for this date" : `${remaining} seat${remaining === 1 ? "" : "s"} left`}
        </p>
      )}

      {showBreakdown && quote && (
        <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <dt>
              Subtotal ({quote.totalTravelers} traveller{quote.totalTravelers === 1 ? "" : "s"})
            </dt>
            <dd>{display(quote.subtotalCents)}</dd>
          </div>
          {quote.discountCents > 0 && (
            <div className="flex items-center justify-between text-emerald-700">
              <dt>Discount{quote.discountReason ? ` · ${quote.discountReason}` : ""}</dt>
              <dd>−{display(quote.discountCents)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-slate-900">
            <dt>Total</dt>
            <dd>{display(quote.totalCents)}</dd>
          </div>
        </dl>
      )}

      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {overCapacity && (
        <div className="mt-3">
          <Alert tone="warning">This tour takes a maximum of {maxParticipants} travellers.</Alert>
        </div>
      )}
      {underMinimum && !overCapacity && (
        <div className="mt-3">
          <Alert tone="warning">
            This tour needs at least {minParticipants} adult{minParticipants === 1 ? "" : "s"} —
            add {minParticipants - adultsN()} more to continue.
          </Alert>
        </div>
      )}

      {needsCheck ? (
        <Button
          className="mt-4 w-full uppercase tracking-wide"
          size="lg"
          onClick={checkAvailability}
          disabled={!canCheck}
        >
          Check availability
        </Button>
      ) : canBook ? (
        <Button
          onClick={openBookingWindow}
          size="lg"
          className="mt-4 w-full uppercase tracking-wide"
        >
          Book now
        </Button>
      ) : (
        <Button className="mt-4 w-full uppercase tracking-wide" size="lg" disabled>
          Book now
        </Button>
      )}

      {hasOptions && checked && !optionId && (
        <p className="mt-2 text-center text-xs font-semibold text-slate-500">
          Choose a package above to see your total and book.
        </p>
      )}
      <p className="mt-2.5 text-center text-xs text-slate-400">
        {needsCheck
          ? "Payment after confirmation"
          : "Book now opens a small booking window without leaving this page"}
      </p>

      <ul className="mt-4 space-y-1 text-xs text-slate-500">
        <li>🔒 Secure booking — you only pay after choosing a payment method</li>
        <li>⚡ Instant confirmation on most tours</li>
        <li>🗓️ Free cancellation on eligible tours</li>
      </ul>
      <p className="mt-2 truncate text-xs text-slate-400" title={name}>
        {name}
      </p>
    </aside>
    {/* Mobile sticky bottom action bar */}
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white p-3 shadow-lg lg:hidden">
      {needsCheck ? (
        <Button
          className="w-full uppercase tracking-wide"
          size="lg"
          onClick={checkAvailability}
          disabled={!canCheck}
        >
          Check availability
        </Button>
      ) : canBook ? (
        <Button
          onClick={openBookingWindow}
          size="lg"
          className="w-full uppercase tracking-wide"
        >
          Book now
        </Button>
      ) : (
        <Button className="w-full uppercase tracking-wide" size="lg" disabled>
          Book now
        </Button>
      )}
    </div>
    </>
  );
}