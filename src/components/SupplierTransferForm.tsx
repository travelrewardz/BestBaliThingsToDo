"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { CURRENCIES, EDITABLE_STATUSES } from "@/lib/tour-schema";
import { TRANSFER_TYPES, type TransferType } from "@/lib/transfer-schema";
import { formatMoney, parseMoneyInput } from "@/lib/money";

export type TransferFormValues = {
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  fromDestinationId: string;
  toDestinationId: string;
  transferType: TransferType;
  durationMinutes: string;
  currency: string;
  priceAdult: string;
  priceChild: string;
  tier1Price: string;
  tier1VehicleType: string;
  tier1PassengersWithLuggage: string;
  tier1PassengersNoLuggage: string;
  tier2Price: string;
  tier2VehicleType: string;
  tier2PassengersWithLuggage: string;
  tier2PassengersNoLuggage: string;
  tier3Price: string;
  tier3VehicleType: string;
  tier3PassengersWithLuggage: string;
  tier3PassengersNoLuggage: string;
  meetingPoint: string;
  pickupInfo: string;
  departInfo: string;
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

/**
 * Supplier form for a transfer service: pick-up destination → drop-off
 * destination, vehicle type (taxi, shuttle, private car) and a price.
 */
export function SupplierTransferForm({
  mode,
  transferId,
  status,
  adminNote,
  initial,
  destinations,
}: Props) {
  const router = useRouter();
  const [form, setForm] = useState<TransferFormValues>(initial);
  const [busy, setBusy] = useState<"draft" | "submit" | "upload" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof TransferFormValues>(key: K, value: TransferFormValues[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const canSubmit =
    mode === "create" ||
    !status ||
    (EDITABLE_STATUSES as readonly string[]).includes(status);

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
      set("photoUrl", data.url as string);
    } catch {
      setError("Network error while uploading.");
    } finally {
      setBusy(null);
    }
  }

  async function save(submit: boolean) {
    setError(null);
    if (!form.fromDestinationId || !form.toDestinationId) {
      setError("Choose both a pick-up and a drop-off destination.");
      return;
    }
    if (form.fromDestinationId === form.toDestinationId) {
      setError("Pick-up and drop-off must be different destinations.");
      return;
    }

    setBusy(submit ? "submit" : "draft");
    const       payload = {
      name: form.name,
      slug: form.slug || undefined,
      shortDescription: form.shortDescription,
      description: form.description,
      fromDestinationId: form.fromDestinationId,
      toDestinationId: form.toDestinationId,
      transferType: form.transferType,
      durationMinutes: Number(form.durationMinutes),
      currency: form.currency,
      priceAdultCents: parseMoneyInput(form.priceAdult),
      priceChildCents: parseMoneyInput(form.priceChild),
      tier1Price: form.tier1Price ? parseMoneyInput(form.tier1Price) : undefined,
      tier1VehicleType: form.tier1VehicleType,
      tier1PassengersWithLuggage: form.tier1PassengersWithLuggage ? Number(form.tier1PassengersWithLuggage) : undefined,
      tier1PassengersNoLuggage: form.tier1PassengersNoLuggage ? Number(form.tier1PassengersNoLuggage) : undefined,
      tier2Price: form.tier2Price ? parseMoneyInput(form.tier2Price) : undefined,
      tier2VehicleType: form.tier2VehicleType,
      tier2PassengersWithLuggage: form.tier2PassengersWithLuggage ? Number(form.tier2PassengersWithLuggage) : undefined,
      tier2PassengersNoLuggage: form.tier2PassengersNoLuggage ? Number(form.tier2PassengersNoLuggage) : undefined,
      tier3Price: form.tier3Price ? parseMoneyInput(form.tier3Price) : undefined,
      tier3VehicleType: form.tier3VehicleType,
      tier3PassengersWithLuggage: form.tier3PassengersWithLuggage ? Number(form.tier3PassengersWithLuggage) : undefined,
      tier3PassengersNoLuggage: form.tier3PassengersNoLuggage ? Number(form.tier3PassengersNoLuggage) : undefined,
      meetingPoint: form.meetingPoint || undefined,
      pickupInfo: form.pickupInfo || undefined,
      departInfo: form.departInfo || undefined,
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

  const pricePreview = parseMoneyInput(form.priceAdult);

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

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">Transfer route</h2>
        <p className="mt-1 text-sm text-slate-500">
          Where the ride starts and ends, and what kind of vehicle runs it.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Pick-up destination" required htmlFor="from">
            <Select
              id="from"
              value={form.fromDestinationId}
              onChange={(e) => set("fromDestinationId", e.target.value)}
            >
              <option value="">Select pick-up…</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.region ? ` (${d.region})` : ""}
                </option>
              ))}
            </Select>
            {form.fromDestinationId && (
              <div className="mt-1 text-xs text-slate-500">
                {destinations.find((d) => d.id === form.fromDestinationId)?.region
                  ? `Region: ${destinations.find((d) => d.id === form.fromDestinationId)?.region}`
                  : "Specific info will appear here when destination is selected."}
                <Field label="Depart" htmlFor="depart">
                  <Input
                    id="depart"
                    value={form.departInfo || ""}
                    onChange={(e) => set("departInfo", e.target.value)}
                    placeholder="e.g. Ngurah Rai International Airport"
                  />
                </Field>
              </div>
            )}
          </Field>
          <Field label="Drop-off destination" required htmlFor="to">
            <Select
              id="to"
              value={form.toDestinationId}
              onChange={(e) => set("toDestinationId", e.target.value)}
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
          <Field label="Service type" required htmlFor="type">
            <Select
              id="type"
              value={form.transferType}
              onChange={(e) => set("transferType", e.target.value as TransferType)}
            >
              {TRANSFER_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Journey time (minutes)" required htmlFor="duration">
            <Input
              id="duration"
              type="number"
              min={5}
              max={1440}
              value={form.durationMinutes}
              onChange={(e) => set("durationMinutes", e.target.value)}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">Details</h2>
        <div className="mt-4 space-y-4">
          <Field label="Service name" required htmlFor="name">
            <Input
              id="name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Airport transfer to Ubud — private car"
            />
          </Field>
          <Field label="Slug" hint="Leave blank to generate it from the name" htmlFor="slug">
            <Input
              id="slug"
              value={form.slug}
              onChange={(e) => set("slug", e.target.value)}
              placeholder="airport-transfer-to-ubud"
            />
          </Field>
          <Field label="Short description" required hint="Shown on the card and in search results" htmlFor="short">
            <Input
              id="short"
              value={form.shortDescription}
              onChange={(e) => set("shortDescription", e.target.value)}
              placeholder="Fixed-price private airport transfer to Ubud with meet & greet."
            />
          </Field>
          <Field label="Full description" required htmlFor="description">
            <Textarea
              id="description"
              rows={6}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="What is included, how the driver meets you, luggage space, flight tracking…"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Meeting point" htmlFor="meeting">
              <Input
                id="meeting"
                value={form.meetingPoint}
                onChange={(e) => set("meetingPoint", e.target.value)}
                placeholder="Arrivals hall, look for your name on a sign"
              />
            </Field>
            <Field label="Pick-up instructions" htmlFor="pickup">
              <Input
                id="pickup"
                value={form.pickupInfo}
                onChange={(e) => set("pickupInfo", e.target.value)}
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
            {form.photoUrl && (
              <p className="mt-2 break-all text-xs text-slate-500">Image: {form.photoUrl}</p>
            )}
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-slate-900">Price</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Currency" required htmlFor="currency">
            <Select
              id="currency"
              value={form.currency}
              onChange={(e) => set("currency", e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Price per vehicle" required htmlFor="price">
            <Input
              id="price"
              inputMode="decimal"
              value={form.priceAdult}
              onChange={(e) => set("priceAdult", e.target.value)}
              placeholder="450000"
            />
          </Field>
          <Field label="Child price (optional)" htmlFor="child">
            <Input
              id="child"
              inputMode="decimal"
              value={form.priceChild}
              onChange={(e) => set("priceChild", e.target.value)}
              placeholder="0"
            />
          </Field>
        </div>
        {pricePreview > 0 && (
          <p className="mt-3 text-sm text-slate-600">
            Customers pay{" "}
            <span className="font-semibold text-slate-900">
              {formatMoney(pricePreview, form.currency)}
            </span>{" "}
            per vehicle.
          </p>
        )}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 mt-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Tier pricing</h3>
          <p className="mt-1 text-xs text-slate-500">
            Set different prices for different passenger tiers. Max 3 tiers.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Tier 1 price (per vehicle)" htmlFor="tier1">
              <Input
                id="tier1"
                inputMode="decimal"
                value={form.tier1Price || ""}
                onChange={(e) => set("tier1Price", e.target.value)}
                placeholder="e.g. 50000"
              />
            </Field>
            <Field label="Tier 1 vehicle type" htmlFor="tier1veh">
              <Select
                id="tier1veh"
                value={form.tier1VehicleType || "PRIVATE_CAR"}
                onChange={(e) => set("tier1VehicleType", e.target.value as TransferType)}
              >
                {TRANSFER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tier 1 passengers (with luggage)" htmlFor="tier1lug">
              <Input
                id="tier1lug"
                type="number"
                min={1}
                max={60}
                value={form.tier1PassengersWithLuggage || "4"}
                onChange={(e) => set("tier1PassengersWithLuggage", e.target.value)}
              />
            </Field>
            <Field label="Tier 1 passengers (no luggage)" htmlFor="tier1nolug">
              <Input
                id="tier1nolug"
                type="number"
                min={1}
                max={60}
                value={form.tier1PassengersNoLuggage || "2"}
                onChange={(e) => set("tier1PassengersNoLuggage", e.target.value)}
              />
            </Field>
            <Field label="Tier 2 price (per vehicle)" htmlFor="tier2">
              <Input
                id="tier2"
                inputMode="decimal"
                value={form.tier2Price || ""}
                onChange={(e) => set("tier2Price", e.target.value)}
                placeholder="e.g. 45000"
              />
            </Field>
            <Field label="Tier 2 vehicle type" htmlFor="tier2veh">
              <Select
                id="tier2veh"
                value={form.tier2VehicleType || "PRIVATE_CAR"}
                onChange={(e) => set("tier2VehicleType", e.target.value as TransferType)}
              >
                {TRANSFER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tier 2 passengers (with luggage)" htmlFor="tier2lug">
              <Input
                id="tier2lug"
                type="number"
                min={1}
                max={60}
                value={form.tier2PassengersWithLuggage || "3"}
                onChange={(e) => set("tier2PassengersWithLuggage", e.target.value)}
              />
            </Field>
            <Field label="Tier 2 passengers (no luggage)" htmlFor="tier2nolug">
              <Input
                id="tier2nolug"
                type="number"
                min={1}
                max={60}
                value={form.tier2PassengersNoLuggage || "2"}
                onChange={(e) => set("tier2PassengersNoLuggage", e.target.value)}
              />
            </Field>
            <Field label="Tier 3 price (per vehicle)" htmlFor="tier3">
              <Input
                id="tier3"
                inputMode="decimal"
                value={form.tier3Price || ""}
                onChange={(e) => set("tier3Price", e.target.value)}
                placeholder="e.g. 40000"
              />
            </Field>
            <Field label="Tier 3 vehicle type" htmlFor="tier3veh">
              <Select
                id="tier3veh"
                value={form.tier3VehicleType || "PRIVATE_CAR"}
                onChange={(e) => set("tier3VehicleType", e.target.value as TransferType)}
              >
                {TRANSFER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tier 3 passengers (with luggage)" htmlFor="tier3lug">
              <Input
                id="tier3lug"
                type="number"
                min={1}
                max={60}
                value={form.tier3PassengersWithLuggage || "2"}
                onChange={(e) => set("tier3PassengersWithLuggage", e.target.value)}
              />
            </Field>
            <Field label="Tier 3 passengers (no luggage)" htmlFor="tier3nolug">
              <Input
                id="tier3nolug"
                type="number"
                min={1}
                max={60}
                value={form.tier3PassengersNoLuggage || "1"}
                onChange={(e) => set("tier3PassengersNoLuggage", e.target.value)}
              />
            </Field>
          </div>
        </section>
        <div className="mt-4 flex flex-wrap gap-5 text-sm text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.instantConfirm}
              onChange={(e) => set("instantConfirm", e.target.checked)}
            />
            Instant confirmation
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.freeCancellation}
              onChange={(e) => set("freeCancellation", e.target.checked)}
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
          <Button
            variant="dark"
            disabled={busy !== null}
            onClick={() => void save(true)}
          >
            {busy === "submit" ? "Submitting…" : "Submit for review"}
          </Button>
        )}
        <span className="text-xs text-slate-500">
          Transfers go live once the admin team approves them.
        </span>
      </div>
    </form>
  );
}
