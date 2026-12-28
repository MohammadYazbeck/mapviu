"use client";

import { useRef, useState } from "react";
import { ArrowDownUp, Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale } from "./locale-provider";
import { digits, filterQuery, floorField, landUses, parseFilters, propertyLabels, residential, sorts, type Filters } from "@/lib/listing-filters";
import { areaInputValue, toDonums, toSquareMeters } from "@/lib/area";

const field = "block w-full min-w-0 min-h-11 rounded-lg border border-line bg-white px-2";
const tool = "flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 text-primary hover:border-primary";
const blank = parseFilters({});

export function ListingFilters({ initial, rate }: { initial: Filters; rate?: number }) {
  const { t, locale } = useLocale();
  const ar = locale === "ar";
  const router = useRouter();
  const sheet = useRef<HTMLDialogElement>(null);
  const [values, set] = useState(initial);
  const [error, setError] = useState("");
  const count = [initial.status, initial.publication, initial.offer, initial.type, initial.land, initial.bedrooms,
    initial.bathrooms, initial.floorMin || initial.floorMax, initial.priceMin || initial.priceMax, initial.areaMin || initial.areaMax].filter(Boolean).length;
  function apply(next: Filters) {
    const query = filterQuery(parseFilters(next));
    router.push("/broker/listings" + (query ? "?" + query : ""));
    sheet.current?.close();
  }
  function reset() { set(blank); setError(""); apply(blank); }
  function select(key: keyof Filters, label: string, options: Record<string, string>) {
    return <label className="min-w-0 space-y-1"><span>{label}</span>
      <select className={field} name={key} value={values[key]} onChange={e => {
        const next = { ...values, [key]: e.target.value };
        set(key === "type" ? { ...next, bedrooms: "", bathrooms: "", floorMin: "", floorMax: "", land: "" } : next);
      }}>
        <option value="">{ar ? "الكل" : "Any"}</option>
        {Object.entries(options).map(([v, name]) => <option value={v} key={v}>{t(name)}</option>)}
      </select>
    </label>;
  }
  const min = ar ? "من" : "Min";
  const max = ar ? "إلى" : "Max";
  function range(kind: "price" | "area" | "floor", label: string) {
    const unit = kind === "price" ? "currency" : "unit";
    const choices = kind === "price" ? ["USD", "SYP"] : [ar ? "م²" : "m²", ar ? "دونم" : "Dunums"];
    return <fieldset className="col-span-2 min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span>{label}</span>
        {kind !== "floor" && <div className="flex items-center rounded-lg border border-line p-0.5">
          {choices.map((name, i) => <button key={name} type="button" aria-pressed={Boolean(values[unit]) === Boolean(i)}
            className="min-h-9 rounded-md px-3 text-xs aria-pressed:bg-primary-subtle aria-pressed:text-primary"
            onClick={() => {
              if (Boolean(values[unit]) === Boolean(i)) return;
              if (kind === "price") return set({ ...values, currency: i ? "SYP" : "" });
              const convert = (v: string) => v && Number.isFinite(Number(v)) ? areaInputValue((i ? toDonums : toSquareMeters)(Number(v))) : v;
              set({ ...values, unit: i ? "donum" : "", areaMin: convert(values.areaMin), areaMax: convert(values.areaMax) });
            }}>{name}</button>)}
        </div>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(["Min", "Max"] as const).map(bound => {
          const key = `${kind}${bound}` as const;
          const hint = bound === "Min" ? min : max;
          return <input key={key} className={field} name={key} aria-label={label + " " + hint} placeholder={hint}
            inputMode={kind === "floor" ? "numeric" : "decimal"} value={values[key]} maxLength={20}
            onChange={e => set({ ...values, [key]: digits(e.target.value) })} />;
        })}
      </div>
      {kind === "price" && <p className="mt-1 text-xs font-normal text-muted">
        {rate ? <bdi dir="ltr">1 USD ≈ {rate.toLocaleString("en-US")} SYP</bdi> : ar ? "البحث بالعملة المختارة فقط" : "Selected currency only until a rate is set."}
      </p>}
    </fieldset>;
  }
  const sortLabel = ar ? "ترتيب" : "Sort";
  const resetLabel = ar ? "مسح الكل" : "Reset all";
  const floor = floorField(values.type);
  return <>
    <div className="flex flex-wrap gap-2">
      <form className="flex min-w-0 flex-1 basis-full sm:basis-48" onSubmit={e => { e.preventDefault(); apply(values); }}>
        <input type="search" aria-label={t("Search")} name="q" maxLength={100} value={values.q} onChange={e => set({ ...values, q: e.target.value })}
          placeholder={ar ? "اسم العقار أو المالك، الهاتف، الموقع" : "Property, owner, phone or location"}
          className="min-h-11 min-w-0 flex-1 rounded-s-lg border border-e-0 bg-white px-3" />
        <button aria-label={t("Search")} title={t("Search")} className="grid w-11 place-items-center rounded-e-lg bg-primary text-white"><Search size={18}/></button>
      </form>
      <button className={tool} title={t("Filter listings")} aria-label={t("Filter listings")} onClick={() => {
        set({ ...initial, q: values.q }); setError(""); sheet.current?.showModal();
      }}><SlidersHorizontal size={17} />{ar ? "تصفية" : "Filters"}
        {!!count && <span className="rounded-full bg-primary px-2 text-xs text-white">{count}</span>}
      </button>
      <label className="relative flex min-w-0 flex-1 items-center sm:max-w-56">
        <ArrowDownUp className="pointer-events-none absolute start-3 text-primary" size={16}/>
        <select className={field + " ps-9"} aria-label={sortLabel} title={sortLabel} value={initial.sort || "newest"}
          onChange={e => apply({ ...values, sort: e.target.value === "newest" ? "" : e.target.value })}>
          {Object.entries(sorts).map(([value, labels]) => <option value={value} key={value}>{labels[ar ? 1 : 0]}</option>)}
        </select>
      </label>
      {filterQuery(initial) && <button className="min-h-11 px-2 text-primary hover:underline" onClick={reset}>{resetLabel}</button>}
    </div>
    <dialog ref={sheet} aria-labelledby="listing-filter-heading" onCancel={() => set({ ...initial, q: values.q })}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-xl bg-white text-inherit backdrop:bg-black/40 sm:inset-0 sm:m-auto sm:max-w-lg sm:rounded-xl">
      <form onSubmit={e => {
        e.preventDefault();
        const valid = parseFilters(values);
        for (const kind of ["area", "price", "floor"] as const) {
          const lo = values[`${kind}Min`], hi = values[`${kind}Max`];
          if (lo !== valid[`${kind}Min`] || hi !== valid[`${kind}Max`] ||
            (kind === "floor" && (!Number.isInteger(Number(lo)) || !Number.isInteger(Number(hi))))) {
            return setError(ar ? "تحقق من الأرقام المدخلة." : "Check the numbers entered.");
          }
          if (lo && hi && Number(lo) > Number(hi)) return setError(ar ? "الحد الأدنى أكبر من الحد الأعلى." : "Minimum cannot exceed maximum.");
        }
        apply(values);
      }}>
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-4 py-2">
          <h2 className="text-lg font-semibold" id="listing-filter-heading">{t("Filter listings")}</h2>
          <button type="button" className="grid size-11 place-items-center" aria-label={t("Close")} title={t("Close")}
            onClick={() => { set({ ...initial, q: values.q }); sheet.current?.close(); }}><X size={19}/></button>
        </header>
        <div className="grid grid-cols-2 gap-4 p-4 text-sm font-medium">
          {select("type", t("Property type"), propertyLabels)}
          {select("offer", t("Offer"), { sale: "Sale", rent: "Rent", both: "Sale and rent", share: "Share" })}
          {residential(values.type) && <>
            {select("bedrooms", t("Bedrooms"), { 1:"1+", 2:"2+", 3:"3+", 4:"4+", 5:"5+" })}
            {select("bathrooms", t("Bathrooms"), { 1:"1+", 2:"2+", 3:"3+", 4:"4+" })}
          </>}
          {floor && range("floor", t(floor === "floor" ? "Floor" : "Number of floors"))}
          {values.type === "land" && <div className="col-span-2">{select("land", t("Land use"),
            { ...Object.fromEntries(Object.entries(landUses).map(([key, name]) => [key, ar ? name : key])), Other: "Other" })}</div>}
          {range("price", ["sale","share"].includes(values.offer) ? t("Price") : ar ? "السعر (الإيجار شهري)" : "Price (rent per month)")}
          {range("area", t("Area"))}
          {select("status", t("Status"), { available: "Available", sold: "Sold", rented: "Rented", archived: "Archived" })}
          {select("publication", t("Publication"), { published: "Published", draft: "Draft" })}
        </div>
        <footer className="sticky bottom-0 border-t border-line bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {error && <p className="mb-2 text-sm text-red-700" role="alert">{error}</p>}
          <div className="flex items-center gap-4">
            <button type="button" onClick={reset} className="min-h-11 text-primary">{resetLabel}</button>
            <button className="ui-button flex-1">{ar ? "عرض النتائج" : "Show results"}</button>
          </div>
        </footer>
      </form>
    </dialog>
  </>;
}
