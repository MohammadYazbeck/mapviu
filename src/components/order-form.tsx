"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { BrokerOrder } from "@/lib/order-service";
import { useLocale } from "@/components/locale-provider";

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-primary)] focus:ring-2 focus:ring-[var(--ui-primary)]/20";

export function OrderForm({ initial, initialListingName = "", initialOwnerName = "", initialOwnerPhone = "" }: {
  initial?: BrokerOrder; initialListingName?: string; initialOwnerName?: string; initialOwnerPhone?: string;
}) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [current, setCurrent] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const data = new FormData(event.currentTarget);
    const body = {
      listingName: String(data.get("listingName") ?? ""),
      requestText: String(data.get("requestText") ?? ""),
      ownerName: String(data.get("ownerName") ?? ""),
      ownerPhone: String(data.get("ownerPhone") ?? ""),
      ...(current ? { expectedVersion: current.version } : {}),
    };
    try {
      const response = await fetch(current ? `/api/broker/orders/${current.id}` : "/api/broker/orders", {
        method: current ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save order.");
      if (!current) router.push(`/broker/orders/${result.id}`);
      else { setCurrent(result as BrokerOrder); setMessage(t("Order saved.")); router.refresh(); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save order."); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!current || !window.confirm(locale === "ar" ? "حذف هذا الطلب نهائياً؟" : "Delete this order permanently?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/broker/orders/${current.id}`, { method: "DELETE",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expectedVersion: current.version }) });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Could not delete order.");
      }
      router.push("/broker/orders");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete order."); setBusy(false); }
  }

  return <form onSubmit={save} className="workspace-form mt-7 max-w-2xl space-y-5">
    <label className="block text-sm font-medium">{t("Listing name")}
      <input name="listingName" required minLength={2} maxLength={120} defaultValue={initial?.listingName ?? initialListingName}
        autoComplete="off" className={inputClass} />
    </label>
    <label className="block text-sm font-medium">{t("Order details")}
      <textarea name="requestText" required maxLength={5000} rows={8} defaultValue={initial?.requestText ?? ""}
        className={`${inputClass} min-h-40 resize-y`} />
    </label>
    <div className="grid gap-5 sm:grid-cols-2">
      <label className="block text-sm font-medium">{t("Owner name")}
        <input name="ownerName" required minLength={2} maxLength={120} defaultValue={initial?.ownerName ?? initialOwnerName}
          autoComplete="off" className={inputClass} />
      </label>
      <label className="block text-sm font-medium">{t("Owner phone")}
        <input name="ownerPhone" type="tel" required minLength={5} maxLength={40} defaultValue={initial?.ownerPhone ?? initialOwnerPhone}
          autoComplete="off" dir="ltr" className={inputClass} />
      </label>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--ui-primary-hover)]">{message}</p>}
    <div className="flex flex-wrap items-center gap-3 border-t border-[var(--ui-border)] pt-5">
      <button type="submit" disabled={busy} className="min-h-11 rounded-md bg-[var(--ui-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
        {busy ? locale === "ar" ? "جارٍ الحفظ..." : "Saving..." : t(current ? "Save changes" : "Create order")}
      </button>
      {current && <button type="button" disabled={busy} onClick={() => void remove()}
        className="min-h-11 rounded-md border border-[var(--ui-accent-subtle)] px-4 text-sm font-semibold text-[var(--ui-warning)] hover:bg-[var(--ui-accent-subtle)] disabled:opacity-60">
        {t("Delete order")}
      </button>}
    </div>
  </form>;
}
