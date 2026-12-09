"use client";

import { FormEvent, useState } from "react";
import type { BrokerProfile } from "@/lib/broker-profile";
import { useLocale } from "@/components/locale-provider";

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--ui-primary)]";

export function BrokerProfileForm({ initial, fallbackName, readOnly }: {
  initial: BrokerProfile | null; fallbackName: string; readOnly: boolean;
}) {
  const { locale, t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const data = new FormData(event.currentTarget);
    const body = Object.fromEntries(["contactName", "contactPhone", "contactWhatsapp", "contactEmail"]
      .map((key) => [key, String(data.get(key) ?? "")]));
    try {
      const response = await fetch("/api/broker/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save profile.");
      setMessage(locale === "ar" ? "تم حفظ بيانات التواصل." : "Profile saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save profile."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save} className="workspace-form mt-8 grid max-w-2xl gap-5 sm:grid-cols-2">
    <label className="text-sm font-medium">{t("Name")}<input required disabled={readOnly} name="contactName" minLength={2} maxLength={120} defaultValue={initial?.contactName ?? fallbackName} className={inputClass} /></label>
    <label className="text-sm font-medium">{t("Phone")}<input required disabled={readOnly} name="contactPhone" type="tel" minLength={5} maxLength={40} defaultValue={initial?.contactPhone ?? ""} className={inputClass} /></label>
    <label className="text-sm font-medium">{t("WhatsApp (optional)")}<input disabled={readOnly} name="contactWhatsapp" type="tel" maxLength={40} defaultValue={initial?.contactWhatsapp ?? ""} className={inputClass} /></label>
    <label className="text-sm font-medium">{t("Email (optional)")}<input disabled={readOnly} name="contactEmail" type="email" maxLength={254} defaultValue={initial?.contactEmail ?? ""} className={inputClass} /></label>
    {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--ui-primary-hover)] sm:col-span-2">{message}</p>}
    {!readOnly && <button disabled={busy} className="min-h-11 w-full rounded-md bg-[var(--ui-primary)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 sm:w-fit">{t("Save profile")}</button>}
  </form>;
}
