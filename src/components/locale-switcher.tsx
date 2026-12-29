"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import type { Locale } from "@/lib/locale";

const languages: { value: Locale; label: string }[] = [
  { value: "ar", label: "العربية" },
  { value: "en", label: "English" },
];

export function LocaleSwitcher({ inline = false }: { inline?: boolean }) {
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    options.current.find((option) => option?.dataset.locale === locale)?.focus();
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    function dismissOnFocus(event: FocusEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("focusin", dismissOnFocus);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismissOnFocus);
    };
  }, [open, locale]);

  async function change(nextLocale: Locale) {
    setOpen(false);
    trigger.current?.focus();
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
      setLocale(nextLocale);
      router.refresh();
      setBusy(false);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  if (inline) return <div>
    <div role="group" aria-label={t("Language")} aria-busy={busy}
      className="inline-flex rounded-xl bg-[var(--ui-page)] p-1">
      {languages.map(({ value, label }) => <button key={value} type="button" lang={value}
        aria-pressed={locale === value} disabled={busy} onClick={() => void change(value)}
        className="min-h-11 rounded-lg px-3 text-sm font-medium text-[var(--ui-text-secondary)] aria-pressed:bg-[var(--ui-primary)] aria-pressed:text-white disabled:opacity-70">
        {label}
      </button>)}
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{t("Language change failed")}</p>}
  </div>;

  return <div ref={root} dir="ltr" className="relative">
    <button ref={trigger} type="button" disabled={busy} aria-label={`${t("Language")}: ${languages.find(item => item.value === locale)?.label}`}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? "language-options" : undefined}
      onClick={() => { setError(false); setOpen((value) => !value); }}
      className={`flex h-10 w-[92px] items-center justify-between gap-1 rounded-md border bg-white px-2.5 text-xs font-semibold text-[var(--ui-text)] transition-colors hover:border-[var(--ui-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)] disabled:opacity-60 lg:w-[108px] lg:text-sm ${open ? "border-[var(--ui-primary)]" : "border-[var(--ui-border)]"}`}>
      <span lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="truncate">{languages.find((item) => item.value === locale)?.label}</span>
      <ChevronDown size={15} className={`shrink-0 text-[var(--ui-text-secondary)] transition-transform duration-150 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
    {open && <div id="language-options" role="menu" aria-label={t("Language")}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const index = options.current.findIndex((option) => option === document.activeElement);
          options.current[(index + (event.key === "ArrowDown" ? 1 : languages.length - 1)) % languages.length]?.focus();
        }
      }}
      className="locale-menu absolute start-0 top-full z-50 mt-2 w-40 rounded-md border border-[var(--ui-border)] bg-white p-1 shadow-[0_8px_24px_rgba(20,33,43,0.12)]">
      {languages.map((item, index) => <button key={item.value} ref={(element) => { options.current[index] = element; }}
        type="button" role="menuitemradio" aria-checked={locale === item.value} data-locale={item.value}
        lang={item.value} onClick={() => void change(item.value)}
        className={`flex min-h-10 w-full items-center justify-between gap-2 rounded px-3 text-start text-sm transition-colors hover:bg-[var(--ui-page)] focus-visible:bg-[var(--ui-primary-subtle)] focus-visible:outline-none ${locale === item.value ? "font-semibold text-[var(--ui-primary-hover)]" : "text-[var(--ui-text)]"}`}>
        <span dir={item.value === "ar" ? "rtl" : "ltr"}>{item.label}</span>
        {locale === item.value && <Check size={16} aria-hidden="true" />}
      </button>)}
    </div>}
    {error && <p role="alert" className="absolute end-0 top-full z-50 mt-2 w-48 rounded-md border border-red-200 bg-white p-2 text-xs text-red-700 shadow-sm">
      {t("Language change failed")}
    </p>}
  </div>;
}
