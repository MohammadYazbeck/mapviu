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
        term: `${(listing.rentTermMonths ?? 1).toLocaleString(numberLocale === "ar" ? "ar-SY" : "en-US")} ${t(locale, listing.rentTermMonths === 1 ? "month" : "months")}` } : null,
  ].filter((value): value is { label: string; amount: string; term: string | null } => value !== null);
}

export function ListingSummaryRow({ listing, href, imageSrc, locale, headingLevel = 2, action, rate, dashboard = false }: {
  listing: ListingSummaryData;
  href: string;
  imageSrc: string | null;
  locale: Locale;
  headingLevel?: 2 | 3;
  action?: ReactNode;
  rate?: number;
  dashboard?: boolean;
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
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return <li className="property-row">
    <Link href={href} className="property-record">
      <div className="property-thumbnail">
        {imageSrc ? <Image src={imageSrc} alt="" fill unoptimized className="object-cover" /> :
          <span>{t(locale, "No photo")}</span>}
      </div>
      <div className="property-description">
        <Heading><bdi>{listing.title}</bdi></Heading>
        <p><bdi>{t(locale, propertyLabels[listing.propertyType] ?? "Other")}</bdi>
          {listing.locationText && <> · <bdi>{listing.locationText}</bdi></>}</p>
        {facts.length > 0 && <p>{facts.map(fact => <bdi key={fact}>{fact}</bdi>)}</p>}
        <div className="property-state">{publication}<span>{status}</span></div>
        {listing.updatedAt && <ListingModified updatedAt={listing.updatedAt} locale={locale} />}
      </div>
      <div className="property-prices">
        {priceLines.length ? priceLines.map(line => <div key={line.label ?? "price"}>
          <div className="property-amount">
            {line.label && <span>{line.label}</span>}
            <bdi dir="ltr">{line.amount}</bdi>
          </div>
          {converted(line.term !== null)}
          {line.term && <p>{t(locale, "Rent term")}: <bdi>{line.term}</bdi></p>}
        </div>) : <span>{t(locale, "On request")}</span>}
      </div>
    </Link>
    {action && <div className="property-share">{action}</div>}
  </li>;
}
