import Image from "next/image";
import { consumeShareLink } from "@/lib/share-service";
import { extraFields } from "@/lib/listing-extras";
import type { PropertyType } from "@/lib/listing-service";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SharedPropertyGallery } from "@/components/shared-property-gallery";
import { SharedPropertyPin } from "@/components/shared-property-pin";
import { Mail, MessageCircle, Phone, UserRound } from "lucide-react";
import "@/app/shared-listing.css";

export const dynamic = "force-dynamic";

const propertyLabels: Record<string, string> = {
  land: "Land", apartment: "Apartment", house: "House / villa", shop: "Shop",
  office: "Office", building: "Building", warehouse: "Warehouse", other: "Other",
};

export default async function SharedListingPage({ params }: { params: Promise<{ token: string }> }) {
  const locale = await getLocale();
  const { token } = await params;
  const shared = consumeShareLink(token);
  if (!shared) return <main className="min-h-screen bg-[var(--ui-page)] px-4 py-10 text-[var(--ui-text)]">
    <div className="mx-auto max-w-3xl">
      <Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-10 w-auto" priority />
      <div className="mt-4"><LocaleSwitcher /></div>
      <h1 className="mt-12 text-2xl font-semibold">{t(locale, "Link unavailable")}</h1>
      <p className="mt-3 text-sm text-[var(--ui-text-secondary)]">{t(locale, "This listing link has expired or is no longer available.")}</p>
    </div>
  </main>;

  const { listing, imageIds, grant } = shared;
  const type = t(locale, propertyLabels[listing.propertyType] ?? "Other");
  const offer = t(locale, listing.offerType === "both" ? "Sale and rent" : listing.offerType === "share" ? "Share" : listing.offerType === "sale" ? "For sale" : "For rent");
  const numberLocale = locale === "ar" ? "ar-SY" : "en-US";
  const formatPrice = (price: number | null, currency: string | null) =>
    price === null ? t(locale, "On request") : `${price.toLocaleString(numberLocale)} ${currency ?? ""}`.trim();
  const highlights = [
    listing.areaSquareMeters !== null ? { label: "Area", value: `${listing.areaSquareMeters.toLocaleString(numberLocale)} ${locale === "ar" ? "م²" : "m²"}` } : null,
    listing.bedrooms !== null ? { label: "Bedrooms", value: String(listing.bedrooms) } : null,
    listing.bathrooms !== null ? { label: "Bathrooms", value: String(listing.bathrooms) } : null,
    listing.floor !== null ? { label: "Floor", value: String(listing.floor) } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);
  const specifications = [
    { label: "Property type", value: type },
    listing.landUse ? { label: "Land use", value: listing.landUse } : null,
    listing.floorCount !== null ? { label: "Floors", value: String(listing.floorCount) } : null,
    ...((extraFields[listing.propertyType as PropertyType] ?? []).map((field) => {
      const value = listing.extras[field.key];
      return value === undefined || value === false ? null :
        { label: field.label, value: value === true ? t(locale, "Yes") : String(value) };
    })),
  ].filter((item): item is { label: string; value: string } => item !== null);
  const whatsappNumber = listing.contactWhatsapp.replace(/\D/g, "");
  const hasMobileAction = listing.showContact && Boolean(listing.contactPhone || whatsappNumber || listing.contactEmail);
  const showBrokerHeading = listing.showContact && Boolean(listing.contactName);

  return <main className="shared-page min-h-screen">
    <header className="border-b border-[var(--ui-border)] bg-white px-4 py-3 sm:px-8">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-8 w-auto sm:h-10" priority />
        <LocaleSwitcher />
      </div>
    </header>
    <article className={`shared-article mx-auto px-4 pt-7 sm:px-8 sm:pb-16 sm:pt-12 ${hasMobileAction ? "pb-28" : "pb-16"}`}>
      <div className="shared-meta flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="rounded bg-[var(--ui-primary-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ui-primary-hover)]">{offer}</span>
        <span className="text-[var(--ui-text-secondary)]">{type}</span>
        <span className="rounded border border-[var(--ui-border)] bg-white px-2 py-0.5 text-xs font-semibold text-[var(--ui-text-secondary)]">
          {t(locale, listing.status[0].toUpperCase() + listing.status.slice(1))}
        </span>
      </div>
      {showBrokerHeading ? <div className="shared-broker mt-6 flex min-w-0 items-center gap-4 pb-6 sm:gap-5 sm:pb-8">
        <div className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--ui-primary-subtle)] text-[var(--ui-primary)] ring-2 ring-[var(--ui-primary-subtle)] ring-offset-2 ring-offset-white sm:size-24">
          {listing.brokerPhotoAvailable ? <Image src={`/api/share/broker-photo?grant=${encodeURIComponent(grant)}`}
            width={80} height={80} alt="" unoptimized className="size-full object-cover" /> :
            <UserRound size={30} strokeWidth={1.6} aria-hidden="true" />}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--ui-primary)]">{locale === "ar" ? "الوسيط" : "Broker"}</p>
          <h1 className="shared-broker-name mt-1 break-words font-semibold">{listing.contactName}</h1>
        </div>
      </div> : <h1 className="shared-property-title mt-5 break-words">{listing.title}</h1>}
      {showBrokerHeading && <h2 className="shared-property-title mt-6 break-words">{listing.title}</h2>}
      {listing.locationText && <p className="shared-location mt-3 text-sm sm:text-base">{listing.locationText}</p>}

      <SharedPropertyGallery imageIds={imageIds} grant={grant} title={listing.title} locale={locale} />

      {highlights.length > 0 && <section className="mt-8 sm:mt-10" aria-labelledby="highlights-heading">
        <h2 id="highlights-heading" className="shared-section-label mb-3">{t(locale, "Property overview")}</h2>
        <dl className={`shared-highlights grid ${highlights.length === 1 ? "grid-cols-1" : "grid-cols-2"} sm:grid-cols-4`}>
          {highlights.map((item) => <div key={item.label}>
            <dt>{t(locale, item.label)}</dt>
            <dd className="break-words">{item.value}</dd>
          </div>)}
        </dl>
      </section>}

      <div className="mt-6 grid gap-x-12 gap-y-8 sm:mt-9 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 min-w-0 lg:order-1">
          {listing.description && <section className="mt-2 lg:mt-0" aria-labelledby="description-heading">
            <h2 id="description-heading" className="shared-section-title">{t(locale, "Description")}</h2>
            <p className="shared-description mt-4 whitespace-pre-wrap break-words">{listing.description}</p>
          </section>}

          <section className="mt-8" aria-labelledby="details-heading">
            <h2 id="details-heading" className="shared-section-title">{t(locale, "Property details")}</h2>
            <dl className="mt-4 grid grid-cols-1 gap-x-8 border-t border-[var(--ui-border)] sm:grid-cols-2">
              {specifications.map((item) => <div key={item.label} className="flex min-w-0 justify-between gap-4 border-b border-[var(--ui-border)] py-3 text-sm">
                <dt className="text-[var(--ui-text-secondary)]">{t(locale, item.label)}</dt>
                <dd className="max-w-[60%] break-words text-end font-medium">{item.value}</dd>
              </div>)}
            </dl>
          </section>

          {listing.latitude !== null && listing.longitude !== null &&
            <SharedPropertyPin latitude={listing.latitude} longitude={listing.longitude} parcelGeometry={listing.parcelGeometry} />}
        </div>

        {(listing.showPrice || listing.showContact) && <aside className="shared-price-panel order-1 -mx-4 self-start px-4 py-6 sm:mx-0 sm:px-5 lg:order-2 lg:sticky lg:top-6">
          {listing.showPrice && <section aria-labelledby="price-heading">
            <h2 id="price-heading" className="text-xs font-semibold text-[var(--ui-text-secondary)]">{t(locale, "Price")}</h2>
            <div className="mt-3 grid grid-cols-1 gap-4">
              {listing.offerType !== "rent" && <div className="min-w-0">
                <p className="text-xs text-[var(--ui-text-secondary)]">{t(locale, listing.offerType === "share" ? "Share" : "Sale")}{listing.saleState === "sold" ? ` | ${t(locale, "Sold")}` : ""}</p>
                <p className="shared-price-amount mt-1 break-words">{formatPrice(listing.salePrice, listing.saleCurrency)}</p>
              </div>}
              {(listing.offerType === "rent" || listing.offerType === "both") && <div className="min-w-0">
                <p className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Rent")}{listing.rentState === "rented" ? ` | ${t(locale, "Rented")}` : ""}</p>
                <p className="shared-price-amount mt-1 break-words">{formatPrice(listing.rentPrice, listing.rentCurrency)}</p>
                <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{listing.rentTermMonths ?? 1} {t(locale, "months")}</p>
              </div>}
            </div>
          </section>}
          {listing.showContact && (listing.contactName || listing.contactPhone || listing.contactWhatsapp || listing.contactEmail) &&
            <section className={listing.showPrice ? "mt-5 border-t border-[var(--ui-border)] pt-5" : ""} aria-labelledby="contact-heading">
              <h2 id="contact-heading" className="text-sm font-semibold">{t(locale, "Contact")}</h2>
              {listing.contactName && !showBrokerHeading && <p className="mt-2 break-words text-sm text-[var(--ui-text-secondary)]">{listing.contactName}</p>}
              <div className="mt-4 flex flex-col gap-2">
                {listing.contactPhone && <a href={`tel:${listing.contactPhone}`}
                  className="block bg-[var(--ui-primary)] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)]">
                  {t(locale, "Call broker")}
                </a>}
                {listing.contactPhone && <p dir="ltr" className="text-center text-xs text-[var(--ui-text-secondary)]">{listing.contactPhone}</p>}
                {whatsappNumber && <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer"
                  className="block border border-[var(--ui-primary)] px-4 py-3 text-center text-sm font-semibold text-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)]">
                  WhatsApp
                </a>}
                {listing.contactEmail && <a href={`mailto:${listing.contactEmail}`}
                  className="break-all py-2 text-sm font-medium text-[var(--ui-primary)] hover:underline">{listing.contactEmail}</a>}
              </div>
            </section>}
        </aside>}
      </div>
    </article>
    {hasMobileAction && <div className="fixed inset-x-0 bottom-0 z-50 flex gap-2 border-t border-[var(--ui-border)] bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_18px_rgba(22,35,43,0.08)] sm:hidden">
      {listing.contactPhone && <a href={`tel:${listing.contactPhone}`}
        className="flex min-h-12 flex-1 items-center justify-center gap-2 bg-[var(--ui-primary)] px-3 text-sm font-semibold text-white">
        <Phone size={18} aria-hidden="true" />{t(locale, "Call broker")}
      </a>}
      {whatsappNumber && <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer"
        className="flex min-h-12 flex-1 items-center justify-center gap-2 border border-[var(--ui-primary)] px-3 text-sm font-semibold text-[var(--ui-primary)]">
        <MessageCircle size={18} aria-hidden="true" />WhatsApp
      </a>}
      {!listing.contactPhone && !whatsappNumber && listing.contactEmail && <a href={`mailto:${listing.contactEmail}`}
        className="flex min-h-12 flex-1 items-center justify-center gap-2 bg-[var(--ui-primary)] px-3 text-sm font-semibold text-white">
        <Mail size={18} aria-hidden="true" />{t(locale, "Email broker")}
      </a>}
    </div>}
  </main>;
}
