"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Alert, Button, ButtonLink, Field, Input, Select, SmartImage } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import {
  CHILD_AGE_HINT,
  INFANT_AGE_HINT,
  formatPackageDate,
  guestLabel,
  optionAvailability,
} from "@/lib/package-options";

type Question = {
  id: string;
  label: string;
  type: "READ_ONLY" | "TEXT" | "SELECT";
  remark: string | null;
  choices: string[];
  required: boolean;
};

type Option = {
  id: string;
  name: string;
  startTime: string | null;
  priceAdultCents: number | null;
  priceChildCents: number | null;
  priceInfantCents: number | null;
  tiers: { minPax: number; maxPax: number | null; priceCents: number }[];
  questions: Question[];
};

type Quote = {
  price?: { adult: number; child: number; infant: number };
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  totalTravelers: number;
  discountReason?: string;
  paymentMethod?: "FULL" | "VENUE";
  bookingFeeCents?: number;
  depositCents?: number;
};

type Props = {
  productId: string;
  slug: string;
  name: string;
  supplierName: string;
  location: string | null;
  meetingPoint: string | null;
  durationLabel: string;
  image: string | null;
  currency: string;
  freeCancellation: boolean;
  importantInfoHtml: string | null;
  minParticipants: number;
  maxParticipants: number;
  tourType: string;
  basePrices: { adult: number; child: number; infant: number };
  options: Option[];
  minDate: string;
  maxDate: string;
  customer: { name: string; email: string } | null;
  blockedReason: string | null;
  /** Values carried over from the tour page's "Book now" link. */
  initialDate?: string;
  initialAdults?: number;
  initialChildren?: number;
  initialInfants?: number;
  initialOptionId?: string;
};

/** Compact −/＋ counter for children & infants (age-based prices). */
function AgeStepper({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const btn =
    "grid h-8 w-8 place-items-center rounded-lg text-lg font-bold text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40";
  return (
    <div className="rounded-xl border border-slate-200 px-3 py-2">
      <p className="text-xs font-semibold text-slate-600">
        {label} <span className="font-normal text-slate-400">· {hint}</span>
      </p>
      <div className="mt-1 flex items-center justify-between">
        <button
          type="button"
          aria-label={`Remove one ${label.toLowerCase()}`}
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value <= 0}
          className={btn}
        >
          −
        </button>
        <span className="text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          aria-label={`Add one ${label.toLowerCase()}`}
          onClick={() => onChange(Math.min(20, value + 1))}
          disabled={value >= 20}
          className={btn}
        >
          +
        </button>
      </div>
    </div>
  );
}

function StepCard({
  n,
  title,
  children,
  className = "",
}: {
  n: number;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}>
      <h2 className="flex items-center gap-2.5 font-display text-lg font-bold text-slate-900">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * Full-page booking flow opened in its own window from the header's
 * "Book now": date → departure time → guests → extras, then the guest's
 * details and a hand-off to checkout for the payment.
 */
export function BookingPage(props: Props) {
  const {
    productId,
    slug,
    name,
    meetingPoint,
    durationLabel,
    image,
    currency,
    freeCancellation,
    importantInfoHtml,
    minParticipants,
    maxParticipants,
    tourType,
    basePrices,
    options,
    minDate,
    maxDate,
    customer,
    blockedReason,
    initialDate,
    initialAdults,
    initialChildren,
    initialInfants,
    initialOptionId,
  } = props;

  const [step, setStep] = useState<"choose" | "details" | "done">("choose");
  const [date, setDate] = useState(
    initialDate && initialDate >= minDate && initialDate <= maxDate ? initialDate : minDate
  );
  const [optionId, setOptionId] = useState(
    initialOptionId && options.some((o) => o.id === initialOptionId) ? initialOptionId : ""
  );
  const [adults, setAdults] = useState(
    String(Math.min(50, Math.max(1, minParticipants, initialAdults ?? minParticipants)))
  );
  const [children, setChildren] = useState(String(Math.min(20, Math.max(0, initialChildren ?? 0))));
  const [infants, setInfants] = useState(String(Math.min(20, Math.max(0, initialInfants ?? 0))));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [coupon, setCoupon] = useState("");
  const [agree, setAgree] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"FULL" | "VENUE">("FULL");

  const [quote, setQuote] = useState<Quote | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: customer?.name ?? "",
    email: customer?.email ?? "",
    phone: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState<{
    reference: string;
    email: string;
    redirect: string;
  } | null>(null);

  const adultsN = Math.max(1, Number(adults) || 1);
  const childrenN = Math.max(0, Number(children) || 0);
  const infantsN = Math.max(0, Number(infants) || 0);
  const total = adultsN + childrenN + infantsN;
  const party = { adults: adultsN, children: childrenN, infants: infantsN, total };
  const limits = { minAdults: minParticipants, maxPax: maxParticipants };

  const selectedOption = useMemo(
    () => options.find((o) => o.id === optionId) ?? null,
    [options, optionId]
  );
  const optionQuestions = selectedOption?.questions ?? [];

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const payload = {
        productId,
        optionId: optionId || null,
        date,
        adults: adultsN,
        children: childrenN,
        infants: infantsN,
        paymentMethod,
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
  }, [productId, optionId, date, adultsN, childrenN, infantsN, coupon, paymentMethod]);

  const overCapacity = tourType === "GROUP" && total > maxParticipants;
  const underMinimum = adultsN < minParticipants;
  const soldOut = remaining !== null && remaining <= 0;
  const needsTime = options.length > 0;
  // Some suppliers sell packages without a fixed departure time ("Flexible").
  // Then the departure step only needs to say which package is being booked.
  const hasTimes = options.some((o) => o.startTime);
  const selectedAvailability = selectedOption
    ? optionAvailability(selectedOption, party, limits)
    : null;
  const quoteReady = Boolean(quote) && !loading && !error;
  const canContinue =
    Boolean(date) &&
    quoteReady &&
    !overCapacity &&
    !underMinimum &&
    !soldOut &&
    !blockedReason &&
    (!needsTime || Boolean(selectedOption)) &&
    (!selectedAvailability || selectedAvailability.bookable) &&
    !loading;

  const display = (cents: number) => formatMoney(cents, quote?.currency || currency);
  const unit = quote?.price ?? {
    adult: selectedOption?.priceAdultCents ?? basePrices.adult,
    child: selectedOption?.priceChildCents ?? basePrices.child,
    infant: selectedOption?.priceInfantCents ?? basePrices.infant,
  };
  const travelDateLabel = date ? formatPackageDate(date) : "";

  function pickOption(id: string) {
    setOptionId(id);
    setAnswers({});
  }

  function startDetails() {
    const missing = optionQuestions.find(
      (q) =>
        (q.type === "TEXT" || q.type === "SELECT") && q.required && !(answers[q.id] ?? "").trim()
    );
    if (missing) {
      setError(`Please answer "${missing.label}" — it is required for this option.`);
      return;
    }
    if (blockedReason) {
      setError(blockedReason);
      return;
    }
    if (!canContinue) {
      if (soldOut) setError("This date is fully booked — please pick another date.");
      else if (overCapacity) setError(`This tour takes a maximum of ${maxParticipants} travellers.`);
      else if (underMinimum)
        setError(`This tour needs at least ${minParticipants} adults — add more adults to continue.`);
      else if (needsTime && !selectedOption) setError("Please choose a departure time.");
      else if (selectedAvailability && !selectedAvailability.bookable)
        setError(selectedAvailability.reason ?? "This departure can't take your party size.");
      else setError("Please check the availability for this date.");
      return;
    }
    setError(null);
    setStep("details");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirmBooking() {
    if (form.name.trim().length < 2) {
      setError("Please enter the lead traveller's full name.");
      return;
    }
    const email = (customer?.email ?? form.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email — your booking confirmation is sent there.");
      return;
    }
    if (!agree) {
      setError("Please accept the cancellation policy to continue.");
      return;
    }
    if (!canContinue) {
      setError("Availability changed — please check the date again.");
      setStep("choose");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          optionId: optionId || null,
          date,
          adults: adultsN,
          children: childrenN,
          infants: infantsN,
          paymentMethod,
          customerName: form.name.trim(),
          customerEmail: email,
          customerPhone: form.phone.trim() || null,
          answers: optionQuestions
            .map((q) => ({
              questionId: q.id,
              label: q.label,
              type: q.type,
              value: q.type === "READ_ONLY" ? (q.remark ?? "") : (answers[q.id] ?? "").trim(),
            }))
            .filter((a) => a.type === "READ_ONLY" || a.value),
          couponCode: coupon.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "We could not create the booking. Please try again.");
        return;
      }
      setBooked({
        reference: data.reference,
        email,
        redirect: data.redirect || `/checkout/${data.id}`,
      });
      setStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network error — your booking was not created.");
    } finally {
      setSubmitting(false);
    }
  }

  const mapsHref = meetingPoint
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meetingPoint)}`
    : null;

  const summary = (
    <SummaryCard
      image={image}
      name={name}
      optionName={selectedOption?.name ?? null}
      date={travelDateLabel}
      time={selectedOption?.startTime ?? null}
      guests={guestLabel(total)}
      duration={durationLabel}
      adults={adultsN}
      childCount={childrenN}
      infants={infantsN}
      unit={unit}
      quote={quote}
      display={display}
      freeCancellation={freeCancellation}
      meetingPoint={meetingPoint}
      footer={
        step === "choose" ? (
          <>
            <Button
              size="lg"
              className="w-full uppercase tracking-wide"
              onClick={startDetails}
              disabled={!canContinue}
            >
              Continue to payment
            </Button>
            <p className="mt-2.5 text-center text-xs text-slate-400">
              Payment after confirmation
            </p>
          </>
        ) : (
          <>
            <Button
              size="lg"
              className="w-full uppercase tracking-wide"
              onClick={() => void confirmBooking()}
              disabled={submitting || !agree || !canContinue}
            >
              {submitting
                ? "Booking…"
                : `Continue to payment${quote ? ` · ${display(quote.paymentMethod === "VENUE" ? quote.depositCents ?? 0 : quote.totalCents)}` : ""}`}
            </Button>
            <p className="mt-2.5 text-center text-xs text-slate-400">
              {customer
                ? "You'll choose PayPal or cash on the next step."
                : "You'll get your booking code by email and WhatsApp after the payment."}
            </p>
          </>
        )
      }
    />
  );

  if (step === "done" && booked) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-12">
        <Link href={`/trip/${slug}`} className="text-sm font-semibold text-brand-700 hover:underline">
          ← Back to tour page
        </Link>
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <p className="text-4xl" aria-hidden>
            🎉
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900">
            Booking received
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Reference{" "}
            <span className="font-mono font-bold text-slate-900">{booked.reference}</span>
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Confirmation sent to <span className="font-semibold">{booked.email}</span>.{" "}
            {display(quote?.totalCents ?? 0)} is due now — pay securely below, no account needed.
          </p>
          {quote?.paymentMethod === "VENUE" && (
            <p className="mt-1 text-sm text-slate-600">
              Pay at venue: {display(quote.depositCents ?? 0)} now, then{" "}
              {display(quote.totalCents - (quote.depositCents ?? 0))} at the venue. The 5% booking fee
              is included in the total.
            </p>
          )}
          <dl className="mt-6 space-y-2 text-left text-sm">
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Tour</dt>
              <dd className="text-right font-semibold text-slate-800">{name}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Date</dt>
              <dd className="text-right font-semibold text-slate-800">
                {travelDateLabel}
                {selectedOption?.startTime ? ` · ${selectedOption.startTime}` : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Travellers</dt>
              <dd className="text-right font-semibold text-slate-800">{total}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-slate-500">
            Keep this reference. The payment link below is yours — you don&apos;t need an account
            to pay or view this booking.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href={booked.redirect} variant="dark">
              Continue to payment
            </ButtonLink>
            <Link href={`/trip/${slug}`} className="text-sm font-semibold text-brand-700 hover:underline">
              Back to the tour →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1120px] px-4 pb-16 pt-5">
      <Link href={`/trip/${slug}`} className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back to tour page
      </Link>

      {step === "choose" ? (
        <>
          <header className="mt-3">
            <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              {name}
            </h1>
            <p className="mt-1 text-sm font-semibold text-slate-600">
              {selectedOption ? selectedOption.name : "Select your date and package below."}
            </p>
          </header>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-5">
              <StepCard n={1} title="Choose date">
                <Input
                  type="date"
                  aria-label="Travel date"
                  value={date}
                  min={minDate}
                  max={maxDate}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
                <p className="mt-1.5 text-xs font-semibold text-brand-700">
                  {travelDateLabel || "Pick a date"}
                </p>
              </StepCard>

              <StepCard n={2} title={hasTimes ? "Choose time" : "Choose package"}>
                {options.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    This tour has no fixed departure times — the supplier confirms your start time
                    after booking.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {options.map((o) => {
                        const avail = optionAvailability(o, party, limits);
                        const selected = optionId === o.id;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => pickOption(o.id)}
                            disabled={!avail.bookable}
                            aria-pressed={selected}
                            title={o.name}
                            className={`rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              selected
                                ? "border-brand-600 bg-brand-50 ring-2 ring-brand-500/20"
                                : "border-slate-200 hover:border-brand-300"
                            }`}
                          >
                            <span className="block text-sm font-bold leading-snug text-slate-900">
                              {o.name}
                            </span>
                            {o.startTime && (
                              <span className="mt-0.5 block text-[11px] font-bold uppercase tracking-wide text-brand-700">
                                {o.startTime}
                              </span>
                            )}
                            <span
                              className={`mt-0.5 block text-[11px] font-semibold ${
                                !avail.bookable
                                  ? "text-amber-600"
                                  : soldOut
                                    ? "text-red-600"
                                    : "text-emerald-600"
                              }`}
                            >
                              {!avail.bookable
                                ? avail.reason
                                : soldOut
                                  ? "Fully booked"
                                  : remaining !== null
                                    ? `${remaining} seat${remaining === 1 ? "" : "s"} left`
                                    : "Available"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {selectedOption
                        ? `Selected: ${selectedOption.name}${selectedOption.startTime ? ` · ${selectedOption.startTime}` : ""}`
                        : "Pick the departure that suits your day."}
                    </p>
                  </>
                )}
              </StepCard>

              <StepCard n={3} title="Guests">
                <div className="flex items-center justify-between rounded-xl border border-slate-300 px-2 py-1.5">
                  <button
                    type="button"
                    aria-label="Remove one adult"
                    onClick={() => setAdults(String(Math.max(minParticipants, adultsN - 1)))}
                    disabled={adultsN <= minParticipants}
                    className="grid h-9 w-9 place-items-center rounded-lg text-xl font-bold text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="text-sm font-bold text-slate-900">
                    {adultsN} adult{adultsN === 1 ? "" : "s"}
                  </span>
                  <button
                    type="button"
                    aria-label="Add one adult"
                    onClick={() => setAdults(String(Math.min(50, adultsN + 1)))}
                    disabled={adultsN >= 50}
                    className="grid h-9 w-9 place-items-center rounded-lg text-xl font-bold text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {display(unit.adult)} per adult · {guestLabel(total)}
                  {minParticipants > 1
                    ? ` · minimum ${minParticipants} adults (children/infants are extra)`
                    : ""}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <AgeStepper
                    label="Children"
                    hint={CHILD_AGE_HINT}
                    value={childrenN}
                    onChange={(v) => setChildren(String(v))}
                  />
                  <AgeStepper
                    label="Infants"
                    hint={INFANT_AGE_HINT}
                    value={infantsN}
                    onChange={(v) => setInfants(String(v))}
                  />
                </div>
              </StepCard>

              <StepCard n={4} title="Extra details">
                {meetingPoint && (
                  <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-sky-800">
                      Venue & start point
                    </p>
                    <p className="mt-0.5 text-sm text-slate-700">{meetingPoint}</p>
                    {mapsHref && (
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-xs font-semibold text-brand-700 hover:underline"
                      >
                        Maps route →
                      </a>
                    )}
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  {optionQuestions.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Additional info for this departure
                      </h3>
                      {optionQuestions.map((q) =>
                        q.type === "READ_ONLY" ? (
                          <p key={q.id} className="mt-2 text-sm text-slate-700">
                            <span className="font-semibold">{q.label}</span>
                            {q.remark ? <span className="text-slate-600"> — {q.remark}</span> : null}
                          </p>
                        ) : q.type === "SELECT" ? (
                          <Field
                            key={q.id}
                            label={q.label}
                            htmlFor={`book-q-${q.id}`}
                            required={q.required}
                            hint={q.remark || undefined}
                            className="mt-2"
                          >
                            <Select
                              id={`book-q-${q.id}`}
                              value={answers[q.id] ?? ""}
                              onChange={(e) =>
                                setAnswers((a) => ({ ...a, [q.id]: e.target.value }))
                              }
                            >
                              <option value="">Choose…</option>
                              {q.choices.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        ) : (
                          <Field
                            key={q.id}
                            label={q.label}
                            htmlFor={`book-q-${q.id}`}
                            required={q.required}
                            hint={q.remark || undefined}
                            className="mt-2"
                          >
                            <Input
                              id={`book-q-${q.id}`}
                              value={answers[q.id] ?? ""}
                              onChange={(e) =>
                                setAnswers((a) => ({ ...a, [q.id]: e.target.value }))
                              }
                              maxLength={500}
                            />
                          </Field>
                        )
                      )}
                    </div>
                  )}
                </div>

                {importantInfoHtml && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                      Good to know
                    </p>
                    <div
                      className="prose-bali mt-1 text-sm text-slate-700"
                      dangerouslySetInnerHTML={{ __html: importantInfoHtml }}
                    />
                  </div>
                )}
              </StepCard>

              {blockedReason && <Alert tone="warning">{blockedReason}</Alert>}
              {overCapacity && (
                <Alert tone="warning">
                  This tour takes a maximum of {maxParticipants} travellers.
                </Alert>
              )}
              {underMinimum && !overCapacity && (
                <Alert tone="warning">
                  This tour needs at least {minParticipants} adult
                  {minParticipants === 1 ? "" : "s"} — add{" "}
                  {minParticipants - adultsN} more to continue.
                </Alert>
              )}
              {error && <Alert tone="error">{error}</Alert>}
            </div>

            <aside className="h-fit lg:sticky lg:top-24">{summary}</aside>
          </div>
        </>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
              ✓ Date and guests
            </span>
            <span className="text-slate-300">—</span>
            <span className="rounded-full bg-brand-700 px-2.5 py-1 text-white">
              2 · Your details and payment
            </span>
            <span className="text-slate-300">—</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1">3 · Confirmation</span>
          </div>

          <header className="mt-3">
            <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Your details and payment
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {name}
              {selectedOption?.startTime
                ? ` · ${travelDateLabel} at ${selectedOption.startTime}`
                : ` · ${travelDateLabel}`}
            </p>
          </header>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="font-display text-lg font-bold text-slate-900">Guest details</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {customer
                    ? "Confirm the lead traveller's details."
                    : "No account needed — book as a guest, then pay securely on the next step."}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Full name" htmlFor="book-name" required>
                    <Input
                      id="book-name"
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Name on the booking"
                      maxLength={100}
                      required
                    />
                  </Field>
                  <Field
                    label="Email"
                    htmlFor="book-email"
                    hint={customer ? "Your booking confirmation is sent here." : undefined}
                    required
                  >
                    <Input
                      id="book-email"
                      type="email"
                      value={customer?.email ?? form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      readOnly={Boolean(customer)}
                      className={customer ? "bg-slate-50" : ""}
                      placeholder="you@email.com"
                      maxLength={120}
                      required
                    />
                  </Field>
                  <Field label="WhatsApp number" htmlFor="book-phone" hint="Optional">
                    <Input
                      id="book-phone"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+62 …"
                      maxLength={30}
                    />
                  </Field>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="font-display text-lg font-bold text-slate-900">Discount coupon</h2>
                <div className="mt-3 flex gap-2">
                  <Input
                    aria-label="Coupon code"
                    value={coupon}
                    onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                    placeholder={customer ? "COUPON CODE" : "Sign in to unlock"}
                    disabled={!customer}
                  />
                  <Button variant="dark" onClick={() => setCoupon((c) => c.trim())} disabled={!customer}>
                    Apply
                  </Button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {customer ? (
                    "The discount is applied to your total automatically."
                  ) : (
                    <>
                      Coupons and deals are for signed-in customers —{" "}
                      <Link
                        href={`/login?next=${encodeURIComponent(`/book/${slug}`)}`}
                        className="font-semibold text-brand-700 hover:underline"
                      >
                        sign in
                      </Link>{" "}
                      to use a code. You can still book as a guest at the regular price.
                    </>
                  )}
                </p>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="font-display text-lg font-bold text-slate-900">Payment</h2>
                <div className="mt-3 grid gap-2">
                  {(
                    [
                      { value: "FULL" as const, title: "Full payment", hint: "No booking fee" },
                      {
                        value: "VENUE" as const,
                        title: "Pay at venue",
                        hint: quote
                          ? `10% deposit now + 5% booking fee (${display(quote.bookingFeeCents ?? 0)})`
                          : "10% deposit now + 5% booking fee",
                      },
                    ] as const
                  ).map((m) => (
                    <label
                      key={m.value}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition ${
                        paymentMethod === m.value
                          ? "border-brand-600 bg-brand-50 ring-2 ring-brand-500/20"
                          : "border-slate-200 hover:border-brand-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment-method"
                        value={m.value}
                        checked={paymentMethod === m.value}
                        onChange={() => setPaymentMethod(m.value)}
                        className="mt-0.5 h-4 w-4 border-slate-300"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-slate-900">{m.title}</span>
                        <span className="block text-xs text-slate-500">{m.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-3 text-sm text-slate-600">
                  {paymentMethod === "VENUE" && quote
                    ? `Pay a ${display(quote.depositCents ?? 0)} deposit now — the ${display(
                        quote.totalCents - (quote.depositCents ?? 0)
                      )} balance is paid at the venue. The 5% booking fee is already included in the total.`
                    : "Your seats are held while you finish the last step. You pay the full total online before the tour — no booking fee."}
                  {freeCancellation ? " Free cancellation until 24 hours before the start." : ""}
                </p>
                <label className="mt-4 flex items-start gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => setAgree(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <span>
                    I agree to the cancellation policy and the safety rules. I understand that
                    discounted bookings are non-refundable but can be rescheduled.
                  </span>
                </label>
              </section>

              {error && <Alert tone="error">{error}</Alert>}
            </div>

            <aside className="h-fit lg:sticky lg:top-24">{summary}</aside>
          </div>
        </>
      )}
    </div>
  );
}

/** Booking summary card — the same totals in both steps. */
function SummaryCard({
  image,
  name,
  optionName,
  date,
  time,
  guests,
  duration,
  adults,
  childCount,
  infants,
  unit,
  quote,
  display,
  freeCancellation,
  meetingPoint,
  footer,
}: {
  image: string | null;
  name: string;
  optionName: string | null;
  date: string;
  time: string | null;
  guests: string;
  duration: string;
  adults: number;
  childCount: number;
  infants: number;
  unit: { adult: number; child: number; infant: number };
  quote: Quote | null;
  display: (cents: number) => string;
  freeCancellation: boolean;
  meetingPoint: string | null;
  footer: ReactNode;
}) {
  const total = quote?.totalCents ?? 0;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        {image ? (
          <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
            <SmartImage src={image} alt={name} fill sizes="80px" />
          </div>
        ) : null}
        <div className="min-w-0">
          <p className="font-display text-sm font-bold leading-snug text-slate-900">{name}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {optionName ?? "Choose your package"}
          </p>
        </div>
      </div>

      <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
        {duration && (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Duration</dt>
            <dd className="text-right font-semibold text-slate-800">{duration}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Date</dt>
          <dd className="text-right font-semibold text-slate-800">{date || "—"}</dd>
        </div>
        {time && (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Time</dt>
            <dd className="text-right font-semibold text-slate-800">{time}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Guests</dt>
          <dd className="text-right font-semibold text-slate-800">
            {adults} adult{adults === 1 ? "" : "s"}
            {childCount > 0 ? `, ${childCount} child${childCount === 1 ? "" : "ren"}` : ""}
            {infants > 0 ? `, ${infants} infant${infants === 1 ? "" : "s"}` : ""}
          </dd>
        </div>
        {meetingPoint && (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Meeting point</dt>
            <dd className="text-right font-semibold text-slate-800">{meetingPoint}</dd>
          </div>
        )}
      </dl>

      <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
        <div className="flex justify-between gap-3 text-slate-600">
          <dt>
            {adults} adult{adults === 1 ? "" : "s"} × {display(unit.adult)}
          </dt>
          <dd>{display(adults * unit.adult)}</dd>
        </div>
        {childCount > 0 && (
          <div className="flex justify-between gap-3 text-slate-600">
            <dt>
              {childCount} child{childCount === 1 ? "" : "ren"} × {display(unit.child)}
            </dt>
            <dd>{display(childCount * unit.child)}</dd>
          </div>
        )}
        {infants > 0 && (
          <div className="flex justify-between gap-3 text-slate-600">
            <dt>
              {infants} infant{infants === 1 ? "" : "s"} × {display(unit.infant)}
            </dt>
            <dd>{display(infants * unit.infant)}</dd>
          </div>
        )}
        {quote && quote.discountCents > 0 && (
          <div className="flex justify-between gap-3 text-emerald-700">
            <dt>Discount{quote.discountReason ? ` · ${quote.discountReason}` : ""}</dt>
            <dd>−{display(quote.discountCents)}</dd>
          </div>
        )}
        {quote && (quote.bookingFeeCents ?? 0) > 0 && (
          <div className="flex justify-between gap-3 text-slate-600">
            <dt>Booking fee (5%)</dt>
            <dd>{display(quote.bookingFeeCents ?? 0)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3 border-t border-slate-100 pt-2 text-base font-extrabold text-slate-900">
          <dt>Total</dt>
          <dd>{display(total)}</dd>
        </div>
        {quote?.paymentMethod === "VENUE" && (
          <div className="mt-1 space-y-1 border-t border-dashed border-slate-200 pt-2 text-xs text-slate-600">
            <div className="flex justify-between gap-3">
              <dt>Deposit paid online now (10%)</dt>
              <dd className="font-semibold">{display(quote.depositCents ?? 0)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Balance at the venue</dt>
              <dd className="font-semibold">
                {display(quote.totalCents - (quote.depositCents ?? 0))}
              </dd>
            </div>
          </div>
        )}
      </dl>
      <p className="mt-1 text-xs text-slate-400">
        All taxes and fees included{quote ? ` · ${guests}` : ""}
      </p>

      <div className="mt-4">{footer}</div>

      <ul className="mt-3 space-y-1 text-xs text-slate-500">
        <li>🔒 Secure booking — you only pay after choosing a payment method</li>
        <li>⚡ Instant confirmation on most tours</li>
        <li>
          {freeCancellation
            ? "🗓️ Free cancellation up to 24 hours before"
            : "🗓️ Cancellation per the supplier's policy"}
        </li>
      </ul>
    </div>
  );
}
