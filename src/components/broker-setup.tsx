"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";

export function BrokerSetup() {
  const { t } = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    try {
      const response = await fetch("/api/broker/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Request failed.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-6 max-w-md space-y-4">
    <label className="block text-sm font-medium">{t("Broker or office name")}
      <input required name="name" minLength={2} maxLength={120} className="mt-2 w-full rounded-md border border-[var(--ui-border)] px-3 py-2.5 outline-none focus:border-[var(--ui-primary)]" />
    </label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button disabled={busy} className="rounded-md bg-[var(--ui-primary)] px-4 py-2.5 font-semibold text-white disabled:opacity-60">
      {busy ? t("Submitting...") : t("Request access")}
    </button>
  </form>;
}
