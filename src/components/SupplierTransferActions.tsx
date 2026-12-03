"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const ICON_BTN =
  "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50";

/** Edit / delete controls for a transfer service row. */
export function SupplierTransferActions({
  transferId,
  transferName,
}: {
  transferId: string;
  transferName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm(`Delete “${transferName}”? This cannot be undone.`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/supplier/transfers/${transferId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not delete this transfer.");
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
          title="Edit transfer"
          aria-label={`Edit ${transferName}`}
          className={ICON_BTN}
          onClick={() => router.push(`/supplier/transfers/${transferId}/edit`)}
        >
          <span aria-hidden>✎</span>
        </button>
        <button
          type="button"
          title="Delete transfer"
          aria-label={`Delete ${transferName}`}
          className={`${ICON_BTN} text-red-600 hover:border-red-300`}
          disabled={busy}
          onClick={() => void remove()}
        >
          <span aria-hidden>🗑</span>
        </button>
      </div>
      {error && <p className="max-w-56 text-right text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
