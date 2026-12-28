import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/lib/locale";
import { t } from "@/lib/locale";
import { PublicationBadge } from "@/components/publication-badge";
import { ListingModified } from "@/components/listing-modified";

export type ListingSummaryData = {
  updatedAt?: string;
  id: string;
  title: string;
  status: string;
  publicationState: string;
  propertyType: string;
  offerType: string;
  salePrice: number | null;
  saleCurrency: string | null;
  rentPrice: number | null;
  rentCurrency: string | null;
  rentTermMonths: number | null;
  priceAmount: number | null;
  currency: string | null;
  areaSquareMeters: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  locationText: string;
  dataVersion: number;
  coverImageId: string | null;
};

import { propertyLabels as labels } from "@/lib/listing-filters";
const propertyLabels: Record<string, string> = labels;

function money(value: number, currency: string | null, locale: Locale) {
  return `${value.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} ${currency ?? ""}`.trim();
}

function prices(listing: ListingSummaryData, locale: Locale, numberLocale: Locale = locale) {
  if (listing.dataVersion === 0) {
    return listing.priceAmount === null ? [] : [{ label: null, amount: money(listing.priceAmount, listing.currency, numberLocale), term: null }];
  }
  return [
    listing.offerType !== "rent" && listing.salePrice !== null
      ? { label: t(locale, listing.offerType === "share" ? "Share" : "Sale"), amount: money(listing.salePrice, listing.saleCurrency, numberLocale), term: null } : null,
    (listing.offerType === "rent" || listing.offerType === "both") && listing.rentPrice !== null
      ? { label: t(locale, "Rent"), amount: money(listing.rentPrice, listing.rentCurrency, numberLocale),
        term: `${(listing.rentTermMonths ?? 1).toLocaleString(numberLocale === "ar" ? "ar-SY" : "en-US")} ${t(locale, "months")}` } : null,
  ].filter((value): value is { label: string; amount: string; term: string | null } => value !== null);
}

export function ListingSummaryRow({ listing, href, imageSrc, locale, headingLevel = 2, action, rate, dashboard = false, featured = false }: {
  listing: ListingSummaryData;
  href: string;
  imageSrc: string | null;
  locale: Locale;
  headingLevel?: 2 | 3;
  action?: ReactNode;
  rate?: number;
  dashboard?: boolean;
  featured?: boolean;
}) {
  const status = t(locale, listing.status[0].toUpperCase() + listing.status.slice(1));
  const publication = <PublicationBadge state={listing.publicationState} locale={locale} />;
  const facts = [
    listing.areaSquareMeters !== null ? `${listing.areaSquareMeters.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} ${locale === "ar" ? "م²" : "m²"}` : null,
    listing.bedrooms !== null ? `${listing.bedrooms} ${t(locale, "Bedrooms")}` : null,
    listing.bathrooms !== null ? `${listing.bathrooms} ${t(locale, "Bathrooms")}` : null,
  ].filter(Boolean);
  const priceLines = prices(listing, locale, dashboard ? "en" : locale);
  function converted(rent: boolean) {
    const amount = rent ? listing.rentPrice : listing.salePrice;
    const currency = rent ? listing.rentCurrency : listing.saleCurrency;
    if (!rate || amount === null || listing.dataVersion === 0 || !["USD", "SYP"].includes(currency ?? "")) return null;
    const usd = currency === "USD";
    const value = usd ? amount * rate : amount / rate;
    return <p className="text-xs font-normal text-muted"><bdi dir="ltr">≈ {value.toLocaleString("en-US", { maximumFractionDigits: 2 })} {usd ? "SYP" : "USD"}</bdi></p>;
  }
  const titleClass = "line-clamp-2 break-words text-sm font-semibold leading-5 text-[var(--ui-text)] group-hover:text-[var(--ui-primary-hover)] sm:text-base";

  if (dashboard) return <li className={featured ? "dashboard-property-card dashboard-property-card--featured" : "dashboard-property-card"}>
    <Link href={href} className="dashboard-property-link group">
      <div className="dashboard-property-image relative overflow-hidden bg-[var(--ui-page)]">
        {imageSrc ? <Image src={imageSrc} alt="" fill unoptimized sizes="(max-width: 639px) 320px, 360px" className="object-cover" /> :
          <span className="flex h-full items-center justify-center px-2 text-center text-xs text-[var(--ui-text-secondary)]">{t(locale, "No photo")}</span>}
        {featured && publication}
      </div>
      <div className="dashboard-property-body">
        {!featured && publication}
        <div className="dashboard-property-heading">
          {headingLevel === 3 ? <h3 className="dashboard-property-title"><bdi>{listing.title}</bdi></h3> : <h2 className="dashboard-property-title"><bdi>{listing.title}</bdi></h2>}
          {listing.locationText && <p className="dashboard-property-location"><bdi>{listing.locationText}</bdi></p>}
          {listing.updatedAt && <div className="mt-1"><ListingModified updatedAt={listing.updatedAt} locale={locale} /></div>}
        </div>
        <div className="dashboard-property-prices">
          {priceLines.length > 0 ? priceLines.map((line, index) => <div key={`${line.label}:${line.amount}`} className={index === 0 ? "dashboard-property-price dashboard-property-price--primary" : "dashboard-property-price dashboard-property-price--secondary"}>
            <span className="dashboard-property-price-label">{line.label ?? t(locale, "Price")}</span>
            <bdi dir="ltr" className="dashboard-property-price-amount">{line.amount}</bdi>
            {line.term && <span className="dashboard-property-price-term"><bdi>{line.term}</bdi></span>}
          </div>) : <p className="dashboard-property-price-amount">{t(locale, "On request")}</p>}
        </div>
        <div className="dashboard-property-facts">
          <span>{t(locale, propertyLabels[listing.propertyType] ?? "Other")}</span>
          {facts.map((fact) => <span key={fact}>{fact}</span>)}
          <span>{status}</span>
        </div>
      </div>
    </Link>
    {action && <div className="dashboard-property-action">{action}</div>}
  </li>;

  return <li className="border-b border-[var(--ui-border)] last:border-b-0">
    <Link href={href} className="group grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-2 px-3 py-3 transition-colors hover:bg-[var(--ui-page)] active:bg-[var(--ui-primary-subtle)] sm:grid-cols-[120px_minmax(0,1fr)_minmax(135px,auto)] sm:gap-x-4 sm:px-4">
      <div className="relative h-[88px] w-[88px] overflow-hidden rounded-md bg-[var(--ui-page)] sm:h-[90px] sm:w-[120px]">
        {imageSrc ? <Image src={imageSrc} alt="" fill unoptimized sizes="160px" className="object-cover" /> :
          <span className="flex h-full items-center justify-center px-2 text-center text-xs text-[var(--ui-text-secondary)]">{t(locale, "No photo")}</span>}
      </div>
      <div className="min-w-0">
        {headingLevel === 3 ? <h3 className={titleClass}>{listing.title}</h3> : <h2 className={titleClass}>{listing.title}</h2>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {publication}
          <span className="text-[var(--ui-text-secondary)]">{status}</span>
        </div>
        <p className="mt-2 line-clamp-2 text-xs text-[var(--ui-text-secondary)] sm:text-sm">
          {t(locale, propertyLabels[listing.propertyType] ?? "Other")}
          {listing.locationText && <> <span aria-hidden="true">|</span> <bdi>{listing.locationText}</bdi></>}
        </p>
        {facts.length > 0 && <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-medium text-[var(--ui-text-secondary)]">
          {facts.map((fact) => <span key={fact}>{fact}</span>)}
        </p>}
        {listing.updatedAt && <div className="mt-1"><ListingModified updatedAt={listing.updatedAt} locale={locale} /></div>}
      </div>
      <div className="col-span-2 min-w-0 border-t border-[var(--ui-border)] pt-2 text-sm font-semibold text-[var(--ui-text)] sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:border-t-0 sm:pt-0 sm:text-end">
        {priceLines.length > 0 ? priceLines.map((line) => <div key={`${line.label}:${line.amount}`} className="break-words leading-5">
          <p>{line.label && <span className="text-xs font-medium text-[var(--ui-text-secondary)]">{line.label} </span>}<bdi dir="ltr" className="text-base text-[var(--ui-primary-hover)]">{line.amount}</bdi></p>
          {converted(line.term !== null)}
          {line.term && <p className="text-xs font-normal text-[var(--ui-text-secondary)]">{t(locale, "Rent term")}: <bdi>{line.term}</bdi></p>}
        </div>) :
          <p>{t(locale, "On request")}</p>}
      </div>
    </Link>
    {action && <div className="flex justify-end px-3 pb-3 sm:-mt-2 sm:px-4">{action}</div>}
  </li>;
}
