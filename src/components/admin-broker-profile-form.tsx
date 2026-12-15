"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import type { AdminBrokerProfile } from "@/lib/admin-service";

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--ui-primary)] focus-visible:ring-2 focus-visible:ring-[var(--ui-primary-subtle)]";

export function AdminBrokerProfileForm({ broker }: { broker: AdminBrokerProfile }) {
  const { t } = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(["organizationName", "ownerName", "contactName", "contactPhone", "contactWhatsapp", "contactEmail"]
      .map((key) => [key, String(form.get(key) ?? "")]));
    try {
      const response = await fetch(`/api/admin/organizations/${encodeURIComponent(broker.id)}/profile`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Could not save profile."));
      setSaved(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not save profile."));
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={save} className="workspace-form mt-5 grid gap-4 sm:grid-cols-2">
    <label className="text-sm font-medium">{t("Broker or office name")}
      <input required name="organizationName" minLength={2} maxLength={120} defaultValue={broker.organizationName} className={inputClass} />
    </label>
    <label className="text-sm font-medium">{t("Account name")}
      <input required name="ownerName" minLength={2} maxLength={120} defaultValue={broker.ownerName} className={inputClass} />
    </label>
    <div className="text-sm font-medium sm:col-span-2">
      <span>{t("Sign-in email")}</span>
      <p dir="ltr" className="mt-1.5 break-all text-sm font-normal text-[var(--ui-text-secondary)]">{broker.ownerEmail.endsWith("@phone.invalid") ? "-" : broker.ownerEmail}</p>
    </div>
    <label className="text-sm font-medium">{t("Contact name")}
      <input name="contactName" maxLength={120} defaultValue={broker.contactName} className={inputClass} />
    </label>
    <label className="text-sm font-medium">{t("Contact phone")}
      <input name="contactPhone" type="tel" maxLength={40} defaultValue={broker.contactPhone} className={inputClass} />
    </label>
    <label className="text-sm font-medium">{t("WhatsApp (optional)")}
      <input name="contactWhatsapp" type="tel" maxLength={40} defaultValue={broker.contactWhatsapp} className={inputClass} />
    </label>
    <label className="text-sm font-medium">{t("Email (optional)")}
      <input name="contactEmail" type="email" maxLength={254} defaultValue={broker.contactEmail} className={inputClass} />
    </label>
    <p className="text-xs text-[var(--ui-text-secondary)] sm:col-span-2">{t("Contact name and phone must be provided together.")}</p>
    {error && <p role="alert" className="text-sm text-[var(--ui-error)] sm:col-span-2">{error}</p>}
    {saved && <p role="status" className="text-sm text-[var(--ui-primary-hover)] sm:col-span-2">{t("Changes saved")}</p>}
    <button disabled={busy} className="min-h-11 w-fit rounded-md bg-[var(--ui-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
      {busy ? t("Please wait...") : t("Save profile")}
    </button>
  </form>;
}
