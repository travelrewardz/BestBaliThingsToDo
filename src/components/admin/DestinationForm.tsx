"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { ImageUrlField } from "@/components/admin/ImageUrlField";

export type DestinationValues = {
  name: string;
  slug: string;
  region: string;
  description: string;
  intro: string;
  ctaText: string;
  ctaDescription: string;
  title: string;
  highlights: { title: string; description: string }[];
  heroImage: string;
  image: string;
  isGroup: boolean;
  parentId: string;
  sortOrder: string;
  active: boolean;
};

export function DestinationForm({
  initial,
  mode,
  destinationId,
  parents = [],
}: {
  initial: DestinationValues;
  mode: "create" | "edit";
  destinationId?: string;
  parents?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [cards, setCards] = useState<{ title: string; description: string }[]>(() => {
    const base = (initial.highlights || []).slice(0, 4);
    while (base.length < 4) base.push({ title: "", description: "" });
    return base;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = (key: keyof DestinationValues) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const target = e.target as HTMLInputElement;
    setV((prev) => ({ ...prev, [key]: target.type === "checkbox" ? target.checked : target.value }));
    setSaved(false);
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(mode === "create" ? "/api/admin/destinations" : `/api/admin/destinations/${destinationId}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: v.name,
          slug: v.slug || undefined,
          // A root group is name-only and lives outside the public destination pages.
          region: v.isGroup ? undefined : v.region || undefined,
          description: v.isGroup ? undefined : v.description || undefined,
          intro: v.isGroup ? undefined : v.intro || undefined,
          ctaText: v.isGroup ? undefined : v.ctaText || undefined,
          ctaDescription: v.isGroup ? undefined : v.ctaDescription || undefined,
          title: v.isGroup ? undefined : v.title || undefined,
          highlights: v.isGroup
            ? []
            : cards
                .map((c) => ({ title: c.title.trim(), description: c.description.trim() }))
                .filter((c) => c.title),
          heroImage: v.isGroup ? undefined : v.heroImage || undefined,
          image: v.isGroup ? undefined : v.image || undefined,
          isGroup: v.isGroup,
          parentId: v.isGroup ? undefined : v.parentId || undefined,
          sortOrder: Number(v.sortOrder) || 0,
          active: v.active,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not save this destination.");
        return;
      }
      setSaved(true);
      router.refresh();
      if (mode === "create") router.push("/admin/destinations");
    } catch {
      setError("Network error — your changes were not saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {saved && mode === "edit" && <div className="mb-4"><Alert tone="success">Destination saved.</Alert></div>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" required>
          <Input id="name" value={v.name} onChange={set("name")} required minLength={1} maxLength={120} />
        </Field>
        <Field label="Sort order" htmlFor="sortOrder">
          <Input id="sortOrder" type="number" min="0" value={v.sortOrder} onChange={set("sortOrder")} />
        </Field>

        <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-700 sm:col-span-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={v.isGroup}
            onChange={(e) => {
              setV((prev) => ({ ...prev, isGroup: e.target.checked, parentId: e.target.checked ? "" : prev.parentId }));
              setSaved(false);
            }}
          />
          <span>
            Root destination (group only)
            <span className="mt-0.5 block text-xs font-normal text-slate-500">
              Just a name — no page, no tours. It is hidden from the destination pages and only
              groups sub-destinations (e.g. Kuta &amp; Legian) in the supplier transfer form.
            </span>
          </span>
        </label>

        {!v.isGroup && parents.length > 0 && (
          <Field
            label="Parent destination"
            htmlFor="parentId"
            className="sm:col-span-2"
            hint="Optional — nest this place under a root destination so it appears in that group in the transfer form."
          >
            <Select id="parentId" value={v.parentId} onChange={set("parentId")}>
              <option value="">No parent (top level)</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {!v.isGroup && (
          <>
            <Field label="URL slug" htmlFor="slug" hint="Leave empty to generate it from the name.">
              <Input id="slug" value={v.slug} onChange={set("slug")} maxLength={80} placeholder="ubud" />
            </Field>
            <Field label="Region" htmlFor="region" hint="e.g. South Bali, Central Bali.">
              <Input id="region" value={v.region} onChange={set("region")} maxLength={80} />
            </Field>
            <ImageUrlField
              label="Hero image"
              htmlFor="heroImage"
              subdir="destinations"
              hint="Paste a URL or upload from your device."
              value={v.heroImage}
              onChange={(value) => {
                setV((prev) => ({ ...prev, heroImage: value }));
                setSaved(false);
              }}
            />
            <ImageUrlField
              label="Card image"
              htmlFor="image"
              subdir="destinations"
              hint="Paste a URL or upload from your device."
              value={v.image}
              onChange={(value) => {
                setV((prev) => ({ ...prev, image: value }));
                setSaved(false);
              }}
            />
            <Field label="Description" htmlFor="description" className="sm:col-span-2">
              <Textarea id="description" value={v.description} onChange={set("description")} maxLength={2000} />
            </Field>
            <Field label="SEO intro" htmlFor="intro" className="sm:col-span-2" hint="Unique copy for the destination landing page.">
              <Textarea id="intro" value={v.intro} onChange={set("intro")} maxLength={4000} className="min-h-32" />
            </Field>
            <Field label="CTA" htmlFor="ctaText" className="sm:col-span-2" hint="Call-to-action shown in the hero section (e.g. Book now).">
              <Input id="ctaText" value={v.ctaText} onChange={set("ctaText")} maxLength={200} />
            </Field>
            <Field label="CTA description" htmlFor="ctaDescription" className="sm:col-span-2" hint="Supporting text shown under the CTA in the hero section.">
              <Textarea id="ctaDescription" value={v.ctaDescription} onChange={set("ctaDescription")} maxLength={2000} />
            </Field>
            <Field label="Body title (H1)" htmlFor="title" className="sm:col-span-2" hint="Rich title shown in the body. Falls back to the destination name.">
              <Input id="title" value={v.title} onChange={set("title")} maxLength={200} />
            </Field>

            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-semibold text-slate-700">Highlights (up to 4 hero cards)</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {cards.map((card, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Card {idx + 1}</p>
                    <Field label="Title" htmlFor={`highlight-title-${idx}`}>
                      <Input
                        id={`highlight-title-${idx}`}
                        value={card.title}
                        onChange={(e) => {
                          const next = [...cards];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setCards(next);
                          setSaved(false);
                        }}
                        maxLength={120}
                      />
                    </Field>
                    <Field label="Description" htmlFor={`highlight-desc-${idx}`} className="mt-2">
                      <Textarea
                        id={`highlight-desc-${idx}`}
                        value={card.description}
                        onChange={(e) => {
                          const next = [...cards];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setCards(next);
                          setSaved(false);
                        }}
                        maxLength={1000}
                      />
                    </Field>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={v.active} onChange={set("active")} />
          Active (visible on the site)
        </label>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : mode === "create" ? "Create destination" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
