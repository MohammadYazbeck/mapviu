"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import {
  Building, Building2, Check, ChevronDown, House, LandPlot, LayoutGrid, Minus, Plus, Store, Warehouse, BriefcaseBusiness,
} from "lucide-react";
import type { OfferType, PropertyType } from "@/lib/listing-service";
import { useLocale } from "./locale-provider";

const types = {
  apartment: ["Apartment", Building2], house: ["House / villa", House], land: ["Land", LandPlot],
  shop: ["Shop", Store], office: ["Office", BriefcaseBusiness], building: ["Building", Building],
  warehouse: ["Warehouse", Warehouse], other: ["Other", LayoutGrid],
} as const;
const offers = { sale: "Sale", rent: "Rent", both: "Sale and rent", share: "Share" } as const;

export function ListingSection({ index, title, summary, editing, visible, toggle, children }: {
  index: number; title: string; summary?: string; editing: boolean; visible: boolean;
  toggle: (index: number) => void; children: ReactNode;
}) {
  const id = `listing-section-${index}`;
  const fields = <section id={id} hidden={!visible} data-step={index}>{children}</section>;
  if (!editing) return fields;
  return <div className="edit-group">
    <h2><button type="button" aria-expanded={visible} aria-controls={id} onClick={() => toggle(index)}>
      <span className="min-w-0">
        <span className="block">{title}</span>
        {!visible && summary && <bdi className="block truncate text-xs font-normal text-muted">{summary}</bdi>}
      </span>
      <ChevronDown size={18} aria-hidden="true" />
    </button></h2>
    {fields}
  </div>;
}

export function listingTypeSummary(property: PropertyType, offer: OfferType, t: (key: string) => string) {
  return [t(types[property][0]), t(offers[offer])].join(" · ");
}

export function StepNavigation({ step, labels, go }: {
  step: number; labels: string[]; go: (step: number) => void;
}) {
  const { locale } = useLocale();
  return <nav className="listing-steps" aria-label={locale === "ar" ? "خطوات العقار" : "Listing steps"}>
    {labels.map((label, index) => <button key={label} type="button" title={label}
      aria-current={index === step ? "step" : undefined} onClick={() => go(index)}>
      <span>{index + 1}</span>{" "}<strong>{label}</strong>
    </button>)}
  </nav>;
}

export function ListingChoices({ property, offer, onProperty, onOffer }: {
  property: PropertyType; offer: OfferType; onProperty: (value: PropertyType) => void; onOffer: (value: OfferType) => void;
}) {
  const { t, locale } = useLocale();
  return <>
    <fieldset>
      <legend>{t("Property type")}</legend>
      <div className="listing-types">
        {(Object.keys(types) as PropertyType[]).map(key => {
          const [name, Icon] = types[key];
          return <label key={key}>
            <input className="sr-only" type="radio" name="propertyType" value={key}
              checked={property === key} onChange={() => onProperty(key)} />
            <Icon size={22} strokeWidth={1.6} aria-hidden="true" />
            {t(name)}
            {property === key && <Check size={14} className="choice-check" aria-hidden="true" />}
          </label>;
        })}
      </div>
    </fieldset>
    <fieldset>
      <legend>{t("Offer")}</legend>
      <div className="listing-segments">
        {(Object.keys(offers) as OfferType[]).map(key => <label key={key}>
          <input className="sr-only" type="radio" name="offerType" value={key}
            checked={offer === key} onChange={() => onOffer(key)} />
          {key === "both" ? (locale === "ar" ? "بيع وإيجار" : "Both") : t(offers[key])}
        </label>)}
      </div>
    </fieldset>
  </>;
}

export function PriceInput({ kind, label, amount, currency }: {
  kind: "sale" | "rent"; label: string; amount?: number | null; currency?: string | null;
}) {
  const { t } = useLocale();
  return <div>
    <label htmlFor={kind + "Price"}>{label}</label>
    <div className="listing-composite">
      <input id={kind + "Price"} name={kind + "Price"} type="number" inputMode="numeric"
        min="1" max="2000000000000" required placeholder="0" defaultValue={amount ?? ""} />
      <div role="group" aria-label={t(kind === "sale" ? "Sale currency" : "Rent currency")} className="listing-segments" dir="ltr">
        {["SYP", "USD"].map(unit => <label key={unit}>
          <input className="sr-only" type="radio" name={kind + "Currency"} value={unit}
            defaultChecked={unit === (currency === "USD" ? "USD" : "SYP")} />{unit}
        </label>)}
      </div>
    </div>
  </div>;
}

export function RoomCounter({ name, label, initial, changed }: {
  name: string; label: string; initial?: number | null; changed: () => void;
}) {
  const [value, setValue] = useState(initial?.toString() ?? "");
  const adjust = (delta: number) => {
    setValue(String(Math.min(1000, Math.max(0, Math.trunc(Number(value)) + delta))));
    changed();
  };
  return <div>
    <label htmlFor={name}>{label}</label>
    <div className="listing-composite listing-counter" dir="ltr">
      <button type="button" aria-label={`− ${label}`} disabled={value === "0"} onClick={() => adjust(-1)}><Minus size={17} /></button>
      <input id={name} name={name} type="number" inputMode="numeric" min="0" max="1000" required
        value={value} onChange={event => setValue(event.target.value)} placeholder="–" />
      <button type="button" aria-label={`+ ${label}`} disabled={Number(value) >= 1000} onClick={() => adjust(1)}><Plus size={17} /></button>
    </div>
  </div>;
}

export function ListingPreview({ fields, cover, property, offer }: {
  fields: FormData; cover?: string; property: PropertyType; offer: OfferType;
}) {
  const { t, locale } = useLocale();
  const read = (key: string) => String(fields.get(key) ?? "").trim();
  const address = ["neighborhood", "city", "governorate"].map(read).filter(Boolean).join(locale === "ar" ? "، " : ", ");
  const area = read("areaSquareMeters");
  return <div className="listing-preview">
    {cover && <div className="relative min-h-32"><Image fill unoptimized className="object-cover" src={cover} alt={read("title")} /></div>}
    <div className="min-w-0 p-4">
      <p className="text-xs text-muted">{t(types[property][0])} · {t(offers[offer])}{area && <> · <bdi>{Number(area).toLocaleString("en-US")} m²</bdi></>}</p>
      <h3 className="my-1 text-lg font-bold"><bdi>{read("title") || t("New listing")}</bdi></h3>
      {address && <p className="text-sm text-muted"><bdi>{address}</bdi></p>}
      {["sale", "rent"].map(kind => read(kind + "Price") && <p key={kind} className="mt-2 text-sm">
        {t(kind === "rent" ? "Rent" : offer === "share" ? "Share" : "Sale")}{" "}
        <strong className="text-primary"><bdi>{Number(read(kind + "Price")).toLocaleString("en-US")} {read(kind + "Currency")}</bdi></strong>
        {kind === "rent" && ` / ${read("rentTermMonths")} ${t(read("rentTermMonths") === "1" ? "month" : "months")}`}
      </p>)}
      {read("description") && <p className="mt-3 whitespace-pre-wrap text-sm"><bdi>{read("description")}</bdi></p>}
    </div>
  </div>;
}
