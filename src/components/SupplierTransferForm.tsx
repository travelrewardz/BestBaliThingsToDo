"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { CURRENCIES } from "@/lib/tour-schema";
import { TRANSFER_TYPES, type TransferType, isPerPersonType } from "@/lib/transfer-schema";
import { formatMoney, parseMoneyInput } from "@/lib/money";

export type TransferTierRow = {
  vehicleType: string;
  passengersWithLuggage: string;
  passengersNoLuggage: string;
  price: string;
};

export type TransferRouteRow = {
  fromDestinationId: string;
  toDestinationId: string;
  departTimes: string;
  transferType: TransferType;
  durationMinutes: string;
  currency: string;
  priceAdult: string;
  priceChild: string;
  tiers: TransferTierRow[];
};

export type TransferFormValues = {
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  routes: TransferRouteRow[];
  meetingPoint: string;
  pickupInfo: string;
  instantConfirm: boolean;
  freeCancellation: boolean;
  photoUrl: string;
};

type Props = {
  mode: "create" | "edit";
  transferId?: string;
  status?: string;
  adminNote?: string | null;
  initial: TransferFormValues;
  destinations: { id: string; name: string; region?: string | null }[];
};

const emptyTier = (): TransferTierRow => ({
  vehicleType: "",
  passengersWithLuggage: "4",
  passengersNoLuggage: "4",
  price: "",
});

const emptyRoute = (currency: string): TransferRouteRow => ({
  fromDestinationId: "",
  toDestinationId: "",
  departTimes: "",
  transferType: "PRIVATE_CAR",
  durationMinutes: "60",
  currency,
  priceAdult: "",
  priceChild: "",
  tiers: [],
});

export function SupplierTransferForm({ mode, transferId, status, adminNote, initial, destinations }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<TransferFormValues>(initial);
  const [busy, setBusy] = useState<"draft" | "submit" | "upload" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [draftRoute, setDraftRoute] = useState<TransferRouteRow>(emptyRoute(initial.routes[0]?.currency ?? "USD"));
  const [modalError, setModalError] = useState<string | null>(null);

  const canSubmit =
    mode === "create" ||
    !status ||
    ["DRAFT", "CHANGES_REQUESTED", "REJECTED"].includes(status);

  const setRoute = (index: number, patch: Partial<TransferRouteRow>) =>
    setForm((f) => ({
      ...f,
      routes: f.routes.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));

  const removeRoute = (index: number) =>
    setForm((f) => ({ ...f, routes: f.routes.filter((_, i) => i !== index) }));

  const duplicateRoute = (index: number) =>
    setForm((f) => {
      const src = f.routes[index];
      if (!src) return f;
      const copy = { ...src, tiers: src.tiers.map((t) => ({ ...t })) };
      const next = [...f.routes];
      next.splice(index + 1, 0, copy);
      return { ...f, routes: next };
    });

  const openRouteModal = () => {
    setDraftRoute(emptyRoute(form.routes[0]?.currency ?? initial.routes[0]?.currency ?? "USD"));
    setModalError(null);
    setRouteModalOpen(true);
  };

  const closeRouteModal = () => {
    setRouteModalOpen(false);
    setModalError(null);
  };

  const submitRouteModal = () => {
    if (!draftRoute.fromDestinationId || !draftRoute.toDestinationId) {
      setModalError("Pick-up and drop-off destinations are required.");
      return;
    }
    if (!draftRoute.departTimes.trim()) {
      setModalError("Depart time is required.");
      return;
    }
    if (!draftRoute.durationMinutes || Number(draftRoute.durationMinutes) < 5) {
      setModalError("Journey time must be at least 5 minutes.");
      return;
    }
    if (parseMoneyInput(draftRoute.priceAdult) <= 0) {
      setModalError("Price is required.");
      return;
    }
    setForm((f) => ({ ...f, routes: [...f.routes, { ...draftRoute }] }));
    setRouteModalOpen(false);
    setModalError(null);
  };

  const setDraft = (patch: Partial<TransferRouteRow>) =>
    setDraftRoute((r) => ({ ...r, ...patch }));

  const addDraftTier = () =>
    setDraftRoute((r) => ({ ...r, tiers: [...r.tiers, emptyTier()] }));

  const removeDraftTier = (ti: number) =>
    setDraftRoute((r) => ({ ...r, tiers: r.tiers.filter((_, i) => i !== ti) }));

  const updateDraftTier = (ti: number, patch: Partial<TransferTierRow>) =>
    setDraftRoute((r) => ({
      ...r,
      tiers: r.tiers.map((t, i) => (i === ti ? { ...t, ...patch } : t)),
    }));

  const addTier = (routeIndex: number) =>
    setForm((f) => ({
      ...f,
      routes: f.routes.map((r, i) =>
        i === routeIndex ? { ...r, tiers: [...r.tiers, emptyTier()] } : r
      ),
    }));

  const removeTier = (routeIndex: number, tierIndex: number) =>
    setForm((f) => ({
      ...f,
      routes: f.routes.map((r, i) =>
        i === routeIndex ? { ...r, tiers: r.tiers.filter((_, ti) => ti !== tierIndex) } : r
      ),
    }));

  const updateTier = (routeIndex: number, tierIndex: number, patch: Partial<TransferTierRow>) =>
    setForm((f) => ({
      ...f,
      routes: f.routes.map((r, i) =>
        i === routeIndex
          ? {
              ...r,
              tiers: r.tiers.map((t, ti) => (ti === tierIndex ? { ...t, ...patch } : t)),
            }
          : r
      ),
    }));

  async function upload(file: File) {
    setBusy("upload");
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("subdir", "transfers");
      body.set("alt", form.name);
      const res = await fetch("/api/supplier/uploads", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not upload that photo.");
        return;
      }
      setForm((f) => ({ ...f, photoUrl: data.url as string }));
    } catch {
      setError("Network error while uploading.");
    } finally {
      setBusy(null);
    }
  }

  function validate(): string | null {
    if (!form.name.trim() || form.name.trim().length < 3) return "Please add a service name (at least 3 characters).";
    if (form.shortDescription.trim().length < 10) return "Please add a short description of at least 10 characters.";
    if (form.description.trim().length < 20) return "Please add a full description of at least 20 characters.";
    if (form.routes.length === 0) return "Please add at least one transfer route.";
    for (const [i, r] of form.routes.entries()) {
      if (!r.fromDestinationId || !r.toDestinationId) return `Route ${i + 1}: choose pick-up and drop-off destinations.`;
      const dur = Number(r.durationMinutes);
      if (!dur || dur < 5) return `Route ${i + 1}: journey time must be at least 5 minutes.`;
      if (!r.priceAdult.trim()) return `Route ${i + 1}: price is required.`;
    }
    return null;
  }

  async function save(submit: boolean) {
    setError(null);
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(submit ? "submit" : "draft");
    const payload = {
      name: form.name,
      slug: form.slug || undefined,
      shortDescription: form.shortDescription,
      description: form.description,
      routes: form.routes.map((r) => ({
        fromDestinationId: r.fromDestinationId,
        toDestinationId: r.toDestinationId,
        departTimes: r.departTimes
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        transferType: r.transferType,
        durationMinutes: Number(r.durationMinutes),
        currency: r.currency,
        priceAdultCents: parseMoneyInput(r.priceAdult),
        priceChildCents: parseMoneyInput(r.priceChild),
        tiers: r.tiers.map((t) => ({
          vehicleType: t.vehicleType,
          passengersWithLuggage: t.passengersWithLuggage ? Number(t.passengersWithLuggage) : 1,
          passengersNoLuggage: t.passengersNoLuggage ? Number(t.passengersNoLuggage) : 1,
          priceCents: parseMoneyInput(t.price),
        })),
      })),
      meetingPoint: form.meetingPoint || undefined,
      pickupInfo: form.pickupInfo || undefined,
      instantConfirm: form.instantConfirm,
      freeCancellation: form.freeCancellation,
      media: form.photoUrl.trim() ? [{ url: form.photoUrl.trim(), alt: form.name }] : [],
      submit,
    };

    try {
      const res = await fetch(
        mode === "create" ? "/api/supplier/transfers" : `/api/supplier/transfers/${transferId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not save this transfer.");
        return;
      }
      router.push("/supplier/transfers");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
    >
      {adminNote && <Alert tone="warning">Admin note: {adminNote}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {/* Details */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">Details</h2>
        <p className="mt-1 text-sm text-slate-500">Service name, slug and descriptions shown on the public card.</p>
        <div className="mt-4 space-y-4">
          <Field label="Service name" required htmlFor="name">
            <Input
              id="name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Airport transfer to Ubud — private car"
            />
          </Field>
          <Field label="Slug" hint="Leave blank to generate from the name" htmlFor="slug">
            <Input
              id="slug"
              value={form.slug}
              onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
              placeholder="airport-transfer-to-ubud"
            />
          </Field>
          <Field label="Short description" required htmlFor="short">
            <Input
              id="short"
              value={form.shortDescription}
              onChange={(e) => setForm((f) => ({ ...f, shortDescription: e.target.value }))}
              placeholder="Fixed-price private airport transfer to Ubud with meet & greet."
            />
          </Field>
          <Field label="Full description" required htmlFor="description">
            <Textarea
              id="description"
              rows={6}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What is included, how the driver meets you, luggage space, flight tracking…"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Meeting point" htmlFor="meeting">
              <Input
                id="meeting"
                value={form.meetingPoint}
                onChange={(e) => setForm((f) => ({ ...f, meetingPoint: e.target.value }))}
                placeholder="Arrivals hall, look for your name on a sign"
              />
            </Field>
            <Field label="Pick-up instructions" htmlFor="pickup">
              <Input
                id="pickup"
                value={form.pickupInfo}
                onChange={(e) => setForm((f) => ({ ...f, pickupInfo: e.target.value }))}
                placeholder="Driver waits up to 60 minutes after landing"
              />
            </Field>
          </div>
          <Field label="Photo" hint="JPG or PNG, up to 5 MB">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/*"
                className="text-sm"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
              {busy === "upload" && <span className="text-xs text-slate-500">Uploading…</span>}
            </div>
            {form.photoUrl && <p className="mt-2 break-all text-xs text-slate-500">Image: {form.photoUrl}</p>}
          </Field>
        </div>
      </section>

      {/* Routes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Transfer routes</h2>
            <p className="mt-1 text-sm text-slate-500">
              Add multiple routes to one transfer service. Each route has its own service type, journey time and price.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-5">
          {form.routes.map((route, ri) => {
            const perPerson = isPerPersonType(route.transferType);
            const priceLabel = perPerson ? "Price per person" : "Price per vehicle";
            return (
              <div key={ri} className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-700">Route {ri + 1}</h3>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => duplicateRoute(ri)}>
                      Duplicate
                    </Button>
                    {form.routes.length > 1 && (
                      <Button type="button" variant="ghost" size="sm" className="text-red-600" onClick={() => removeRoute(ri)}>
                        Remove
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Pick-up destination" required htmlFor={`from-${ri}`}>
                    <Select
                      id={`from-${ri}`}
                      value={route.fromDestinationId}
                      onChange={(e) => setRoute(ri, { fromDestinationId: e.target.value })}
                    >
                      <option value="">Select pick-up…</option>
                      {destinations.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.region ? ` (${d.region})` : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Drop-off destination" required htmlFor={`to-${ri}`}>
                    <Select
                      id={`to-${ri}`}
                      value={route.toDestinationId}
                      onChange={(e) => setRoute(ri, { toDestinationId: e.target.value })}
                    >
                      <option value="">Select drop-off…</option>
                      {destinations.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.region ? ` (${d.region})` : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field
                    label="Depart"
                    htmlFor={`depart-${ri}`}
                    hint="Multiple departure times: separate with commas or new lines (e.g. 08:00, 10:00, 12:00)."
                  >
                    <Textarea
                      id={`depart-${ri}`}
                      value={route.departTimes}
                      onChange={(e) => setRoute(ri, { departTimes: e.target.value })}
                      className="min-h-16"
                      placeholder="08:00, 10:00, 12:00"
                    />
                  </Field>

                  <Field label="Service type" required htmlFor={`type-${ri}`}>
                    <Select
                      id={`type-${ri}`}
                      value={route.transferType}
                      onChange={(e) => setRoute(ri, { transferType: e.target.value as TransferType })}
                    >
                      {TRANSFER_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Journey time (minutes)" required htmlFor={`dur-${ri}`}>
                    <Input
                      id={`dur-${ri}`}
                      type="number"
                      min={5}
                      max={1440}
                      value={route.durationMinutes}
                      onChange={(e) => setRoute(ri, { durationMinutes: e.target.value })}
                    />
                  </Field>
                </div>

                {/* Price per route */}
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <h4 className="text-sm font-bold text-slate-700">Price (per route)</h4>
                  <div className="mt-3 grid gap-4 sm:grid-cols-3">
                    <Field label="Currency" required htmlFor={`cur-${ri}`}>
                      <Select
                        id={`cur-${ri}`}
                        value={route.currency}
                        onChange={(e) => setRoute(ri, { currency: e.target.value })}
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={priceLabel} required htmlFor={`price-${ri}`}>
                      <Input
                        id={`price-${ri}`}
                        inputMode="decimal"
                        value={route.priceAdult}
                        onChange={(e) => setRoute(ri, { priceAdult: e.target.value })}
                        placeholder="450000"
                      />
                    </Field>
                    <Field label="Child price (optional)" htmlFor={`child-${ri}`}>
                      <Input
                        id={`child-${ri}`}
                        inputMode="decimal"
                        value={route.priceChild}
                        onChange={(e) => setRoute(ri, { priceChild: e.target.value })}
                        placeholder="0"
                      />
                    </Field>
                  </div>
                  {parseMoneyInput(route.priceAdult) > 0 && (
                    <p className="mt-3 text-sm text-slate-600">
                      Customers pay{" "}
                      <span className="font-semibold text-slate-900">
                        {formatMoney(parseMoneyInput(route.priceAdult), route.currency)}
                      </span>{" "}
                      {perPerson ? "per person." : "per vehicle."}
                    </p>
                  )}

                  {/* Tiers */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">Tiers</h5>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Optional tier pricing. Each tier sets a vehicle type and passenger capacity.
                    </p>
                    <div className="mt-3 space-y-3">
                      {route.tiers.map((tier, ti) => (
                        <div key={ti} className="rounded-xl border border-slate-200 bg-white p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-600">Tier {ti + 1}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-red-600"
                              onClick={() => removeTier(ri, ti)}
                            >
                              Remove
                            </Button>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Vehicle type" htmlFor={`vt-${ri}-${ti}`}>
                              <Input
                                id={`vt-${ri}-${ti}`}
                                value={tier.vehicleType}
                                onChange={(e) => updateTier(ri, ti, { vehicleType: e.target.value })}
                                placeholder="e.g. Toyota Avanza"
                              />
                            </Field>
                            <Field label="Price" htmlFor={`tprice-${ri}-${ti}`}>
                              <Input
                                id={`tprice-${ri}-${ti}`}
                                inputMode="decimal"
                                value={tier.price}
                                onChange={(e) => updateTier(ri, ti, { price: e.target.value })}
                                placeholder="0"
                              />
                            </Field>
                            <Field label="Passengers with luggage" htmlFor={`lug-${ri}-${ti}`}>
                              <Input
                                id={`lug-${ri}-${ti}`}
                                type="number"
                                min={1}
                                max={60}
                                value={tier.passengersWithLuggage}
                                onChange={(e) => updateTier(ri, ti, { passengersWithLuggage: e.target.value })}
                              />
                            </Field>
                            <Field label="Passengers with no luggage" htmlFor={`nolug-${ri}-${ti}`}>
                              <Input
                                id={`nolug-${ri}-${ti}`}
                                type="number"
                                min={1}
                                max={60}
                                value={tier.passengersNoLuggage}
                                onChange={(e) => updateTier(ri, ti, { passengersNoLuggage: e.target.value })}
                              />
                            </Field>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3">
                      <Button type="button" variant="outline" size="sm" onClick={() => addTier(ri)}>
                        + Add tier
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <Button type="button" variant="outline" size="sm" onClick={openRouteModal}>
            + Add transfer route
          </Button>
        </div>
      </section>

      {/* Options */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">Options</h2>
        <div className="mt-4 flex flex-wrap gap-5 text-sm text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.instantConfirm}
              onChange={(e) => setForm((f) => ({ ...f, instantConfirm: e.target.checked }))}
            />
            Instant confirmation
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.freeCancellation}
              onChange={(e) => setForm((f) => ({ ...f, freeCancellation: e.target.checked }))}
            />
            Free cancellation
          </label>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={busy !== null}>
          {busy === "draft" ? "Saving…" : mode === "create" ? "Save draft" : "Save changes"}
        </Button>
        {canSubmit && (
          <Button variant="dark" disabled={busy !== null} onClick={() => void save(true)}>
            {busy === "submit" ? "Submitting…" : "Submit for review"}
          </Button>
        )}
        <span className="text-xs text-slate-500">Transfers go live once the admin team approves them.</span>
      </div>

      {routeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900">Add transfer route</h3>
            <p className="mt-1 text-sm text-slate-500">Fill in the route details, then add it to the list.</p>
            {modalError && (
              <div className="mt-3">
                <Alert tone="error">{modalError}</Alert>
              </div>
            )}
            <div className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Pick-up destination" required>
                  <Select value={draftRoute.fromDestinationId} onChange={(e) => setDraft({ fromDestinationId: e.target.value })}>
                    <option value="">Select pick-up…</option>
                    {destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}{d.region ? ` (${d.region})` : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Drop-off destination" required>
                  <Select value={draftRoute.toDestinationId} onChange={(e) => setDraft({ toDestinationId: e.target.value })}>
                    <option value="">Select drop-off…</option>
                    {destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}{d.region ? ` (${d.region})` : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Depart" hint="Multiple: comma or new line separated.">
                  <Textarea
                    value={draftRoute.departTimes}
                    onChange={(e) => setDraft({ departTimes: e.target.value })}
                    className="min-h-16"
                    placeholder="08:00, 10:00, 12:00"
                  />
                </Field>
                <Field label="Service type" required>
                  <Select value={draftRoute.transferType} onChange={(e) => setDraft({ transferType: e.target.value as TransferType })}>
                    {TRANSFER_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Journey time (minutes)" required>
                  <Input type="number" min={5} max={1440} value={draftRoute.durationMinutes} onChange={(e) => setDraft({ durationMinutes: e.target.value })} />
                </Field>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <h4 className="text-sm font-bold text-slate-700">Price (per route)</h4>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <Field label="Currency" required>
                    <Select value={draftRoute.currency} onChange={(e) => setDraft({ currency: e.target.value })}>
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={isPerPersonType(draftRoute.transferType) ? "Price per person" : "Price per vehicle"} required>
                    <Input inputMode="decimal" value={draftRoute.priceAdult} onChange={(e) => setDraft({ priceAdult: e.target.value })} placeholder="450000" />
                  </Field>
                  <Field label="Child price (optional)">
                    <Input inputMode="decimal" value={draftRoute.priceChild} onChange={(e) => setDraft({ priceChild: e.target.value })} placeholder="0" />
                  </Field>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">Tiers</h5>
                  <Button type="button" variant="outline" size="sm" onClick={addDraftTier}>+ Add tier</Button>
                </div>
                <p className="mt-1 text-xs text-slate-500">Optional tier pricing. Each tier sets a vehicle type and passenger capacity.</p>
                <div className="mt-3 space-y-3">
                  {draftRoute.tiers.map((tier, ti) => (
                    <div key={ti} className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-600">Tier {ti + 1}</span>
                        <Button type="button" variant="ghost" size="sm" className="text-red-600" onClick={() => removeDraftTier(ti)}>Remove</Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Vehicle type">
                          <Input value={tier.vehicleType} onChange={(e) => updateDraftTier(ti, { vehicleType: e.target.value })} placeholder="e.g. Toyota Avanza" />
                        </Field>
                        <Field label="Price">
                          <Input inputMode="decimal" value={tier.price} onChange={(e) => updateDraftTier(ti, { price: e.target.value })} placeholder="0" />
                        </Field>
                        <Field label="Passengers with luggage">
                          <Input type="number" min={1} max={60} value={tier.passengersWithLuggage} onChange={(e) => updateDraftTier(ti, { passengersWithLuggage: e.target.value })} />
                        </Field>
                        <Field label="Passengers with no luggage">
                          <Input type="number" min={1} max={60} value={tier.passengersNoLuggage} onChange={(e) => updateDraftTier(ti, { passengersNoLuggage: e.target.value })} />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button type="button" variant="dark" onClick={submitRouteModal}>Add route</Button>
              <Button type="button" variant="outline" onClick={closeRouteModal}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}