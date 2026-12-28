"use client";

import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { propertyTypes, type OrderPreferences } from "@/lib/order-preferences";
import { useLocale } from "./locale-provider";
import { ListingSummaryRow, type ListingSummaryData } from "./listing-summary-row";

export function readPreferences(form: HTMLFormElement) {
  const data = new FormData(form);
  const number = (key: string) => data.get(key) ? Number(data.get(key)) : null;
  return {
    intent: data.get("intent"), propertyType: data.get("propertyType"), location: data.get("location"),
    currency: data.get("currency"), rentTermMonths: number("rentTermMonths") ?? 1,
    minBudget: number("minBudget"), maxBudget: number("maxBudget"), minArea: number("minArea"), maxArea: number("maxArea"),
  };
}

type Results = { items: ListingSummaryData[]; page: number; hasMore: boolean };
export function OrderMatching({ initial, inputClass }: { initial?: OrderPreferences | null; inputClass: string }) {
  const { t, locale } = useLocale();
  const ar = locale === "ar";
  const [rent, setRent] = useState(initial?.intent === "rent");
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef<AbortController | null>(null);
  const fields = useRef<HTMLFieldSetElement>(null);

  function clear() {
    active.current?.abort();
    setPending(false);
    setError("");
    setResults(null);
  }

  async function find(page: number) {
    const section = fields.current;
    if (!section?.form || pending) return;
    const invalid = section.querySelector<HTMLInputElement>("input:invalid");
    if (invalid) return invalid.reportValidity();
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/broker/orders/matches", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ preferences: readPreferences(section.form), page }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      if (!controller.signal.aborted) setResults(body);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error && cause.message === "Minimum cannot exceed maximum."
        ? t(cause.message) : ar ? "تعذّر البحث في العقارات." : "Could not search properties.");
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return <section className="space-y-4 border-y border-line py-5">
    <fieldset ref={fields} onChange={clear} className="min-w-0">
      <legend className="text-base font-semibold">{ar ? "مواصفات العقار المطلوب" : "Property requirements"}</legend>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm font-medium">
        <label>{ar ? "نوع الطلب" : "Request type"}
          <select name="intent" className={inputClass} defaultValue={initial?.intent} onChange={e => setRent(e.target.value === "rent")}>
            <option value="buy">{ar ? "شراء" : "Buy"}</option><option value="rent">{t("Rent")}</option>
          </select>
        </label>
        <label>{t("Property type")}
          <select name="propertyType" className={inputClass} defaultValue={initial?.propertyType}>
            <option value="">{ar ? "الكل" : "Any type"}</option>
            {Object.entries(propertyTypes).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select>
        </label>
        <label className="col-span-2">{ar ? "المنطقة المفضلة" : "Preferred location"}
          <input name="location" maxLength={100} defaultValue={initial?.location} className={inputClass} />
        </label>
        {(["minArea", "maxArea", "minBudget", "maxBudget"] as const).map((key, index) =>
          <label key={key}>{(ar ? ["أقل مساحة (م²)", "أكبر مساحة (م²)", "أدنى ميزانية", "أعلى ميزانية"]
            : ["Min area (m²)", "Max area (m²)", "Min budget", "Max budget"])[index]}
            <input name={key} type="number" step={index < 2 ? "any" : 1} min="0" max={index < 2 ? 1e9 : 2e12}
              inputMode={index < 2 ? "decimal" : "numeric"} className={inputClass} defaultValue={initial?.[key] ?? ""} />
          </label>)}
        <label>{ar ? "عملة الميزانية" : "Budget currency"}
          <select name="currency" defaultValue={initial?.currency} className={inputClass}><option>SYP</option><option>USD</option></select>
        </label>
        <label hidden={!rent}>{t("Rent term")}
          <select name="rentTermMonths" defaultValue={initial?.rentTermMonths} className={inputClass}>
            {[1,3,6,12,24,36].map(n => <option key={n} value={n}>{n} {t(n === 1 ? "month" : "months")}</option>)}
          </select>
        </label>
      </div>
    </fieldset>
    <button type="button" disabled={pending} onClick={() => void find(1)}
      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary-subtle px-3 text-sm font-semibold text-primary disabled:opacity-60">
      <Search size={17} aria-hidden="true" />
      {pending ? (ar ? "جارٍ البحث..." : "Searching...") : (ar ? "البحث عن عقارات مطابقة" : "Find matching properties")}
    </button>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {results && <div aria-live="polite">
      {!results.items.length ? <p className="text-sm text-muted">{ar ? "لا توجد عقارات مطابقة." : "No matching properties."}</p> :
        <ul className="rounded-xl border border-line bg-white">{results.items.map(item =>
          <ListingSummaryRow key={item.id} listing={item} locale={locale} href={`/broker/listings/${item.id}`}
            imageSrc={item.coverImageId ? `/api/broker/listings/${item.id}/images/${item.coverImageId}` : null} />)}</ul>}
      {(results.page > 1 || results.hasMore) && <div className="flex items-center justify-between text-sm text-primary">
        <button type="button" disabled={pending || results.page === 1} className="min-h-11 disabled:opacity-50" onClick={() => void find(results.page - 1)}>{t("Previous")}</button>
        {results.page}
        <button type="button" disabled={pending || !results.hasMore} className="min-h-11 disabled:opacity-50" onClick={() => void find(results.page + 1)}>{t("Next")}</button>
      </div>}
    </div>}
  </section>;
}
