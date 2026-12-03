"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import type { Locale } from "@/lib/locale";

export function LocaleSwitcher() {
  const { locale, t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function change(nextLocale: Locale) {
    if (nextLocale === locale) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: nextLocale }),
      });
      if (!response.ok) throw new Error("Language change failed");
      window.location.reload();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return <div dir="ltr" className="relative">
    <div aria-busy={busy} className="flex h-10 w-[92px] items-center gap-1 rounded-md border border-[var(--ui-border)] bg-white px-2.5 text-[var(--ui-text)] transition-colors hover:border-[var(--ui-primary)] focus-within:border-[var(--ui-primary)] lg:w-[108px]">
      <select aria-label={t("Language")} value={locale} disabled={busy}
        onChange={(event) => void change(event.target.value as Locale)}
        className="min-w-0 flex-1 appearance-none bg-transparent text-xs font-semibold outline-none disabled:opacity-60 lg:text-sm">
        <option value="ar" lang="ar">العربية</option>
        <option value="en" lang="en">English</option>
      </select>
      <ChevronDown size={14} className="pointer-events-none shrink-0 text-[var(--ui-text-secondary)]" aria-hidden="true" />
    </div>
    {error && <p role="alert" className="absolute end-0 top-full z-50 mt-1 w-48 rounded-md border border-red-200 bg-white p-2 text-xs text-red-700 shadow-md">
      {t("Language change failed")}
    </p>}
  </div>;
}
