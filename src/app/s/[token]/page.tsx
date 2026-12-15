import Image from "next/image";
import { consumeShareLink } from "@/lib/share-service";
import { extraFields } from "@/lib/listing-extras";
import type { PropertyType } from "@/lib/listing-service";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SharedPropertyGallery } from "@/components/shared-property-gallery";
import { SharedPropertyPin } from "@/components/shared-property-pin";
import { FloatingBrokerCall } from "@/components/floating-broker-call";
import { Mail, MapPin, MessageCircle, Phone, UserRound } from "lucide-react";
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
  const location = listing.locationText?.split(/[,،]/).map(part => part.trim())
    .filter((part, index, parts) => part && part !== parts[index - 1]).join(locale === "ar" ? "، " : ", ");
  const months = listing.rentTermMonths ?? 1;
  const term = locale === "ar" && months === 1 ? "شهر" :
    `${months.toLocaleString(numberLocale)} ${t(locale, months === 1 || (locale === "ar" && months > 10) ? "month" : "months")}`;
  const formatPrice = (price: number | null, currency: string | null) =>
    price === null ? t(locale, "On request") : <bdi dir="ltr">{price.toLocaleString(numberLocale)} {currency && <small>{currency}</small>}</bdi>;
  const highlights = [
    listing.bedrooms !== null ? { label: "Bedrooms", value: String(listing.bedrooms) } : null,
    listing.bathrooms !== null ? { label: "Bathrooms", value: String(listing.bathrooms) } : null,
    listing.floor !== null ? { label: "Floor", value: String(listing.floor) } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);
  const specifications = [
    { label: "Property type", value: type },
    listing.areaSquareMeters !== null ? { label: "Area", value: `${listing.areaSquareMeters.toLocaleString(numberLocale)} ${locale === "ar" ? "م²" : "m²"}` } : null,
    listing.landUse ? { label: "Land use", value: listing.landUse } : null,
    listing.floorCount !== null ? { label: "Floors", value: String(listing.floorCount) } : null,
    ...((extraFields[listing.propertyType as PropertyType] ?? []).map((field) => {
      const value = listing.extras[field.key];
      return value === undefined || value === false ? null :
        { label: field.label, value: value === true ? t(locale, "Yes") : String(value) };
    })),
  ].filter((item): item is { label: string; value: string } => item !== null);
  const whatsappNumber = listing.contactWhatsapp.replace(/\D/g, "");
  const hasContact = listing.showContact && Boolean(listing.contactPhone || whatsappNumber || listing.contactEmail);
  const showBrokerHeading = listing.showContact && Boolean(listing.contactName);

  return <main className="shared-page min-h-screen">
    <header className="border-b border-[var(--ui-border)] bg-white px-4 py-3 sm:px-8">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-8 w-auto sm:h-10" priority />
        <LocaleSwitcher />
      </div>
    </header>
    <article className="shared-article mx-auto px-4 pt-4 pb-12 sm:px-8 sm:pt-6">
      {(showBrokerHeading || hasContact) && <div className="shared-broker shared-contact-panel">
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--ui-primary-subtle)] text-[var(--ui-primary)] sm:size-16">
          {listing.brokerPhotoAvailable ? <Image src={`/api/share/broker-photo?grant=${encodeURIComponent(grant)}`}
            width={80} height={80} alt="" unoptimized className="size-full object-cover" /> :
            <UserRound size={24} strokeWidth={1.6} aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          {showBrokerHeading ? <h1 className="shared-broker-name font-semibold"><bdi>{listing.contactName}</bdi></h1> :
            <p className="font-semibold">{t(locale, "Contact")}</p>}
          {hasContact && <p className="mt-1 text-sm text-[var(--ui-text-secondary)]">
            <bdi dir="ltr">{listing.contactPhone || listing.contactWhatsapp || listing.contactEmail}</bdi>
          </p>}
        </div>
        {listing.showContact && listing.contactPhone &&
          <FloatingBrokerCall phone={listing.contactPhone} label={t(locale, "Call broker")} />}
        {hasContact && <div className="shared-contact-actions" role="group" aria-label={t(locale, "Contact")}>
            {listing.contactPhone && <a href={`tel:${listing.contactPhone}`} title={t(locale, "Call broker")}>
              <Phone size={18} aria-hidden="true" /><span>{t(locale, "Call broker")}</span>
            </a>}
            {whatsappNumber && <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer" title="WhatsApp">
              <MessageCircle size={18} aria-hidden="true" /><span>WhatsApp</span>
            </a>}
            {listing.contactEmail && <a href={`mailto:${listing.contactEmail}`} title={listing.contactEmail}>
              <Mail size={18} aria-hidden="true" /><span>{t(locale, "Email broker")}</span>
            </a>}
          </div>}
      </div>}

      <SharedPropertyGallery imageIds={imageIds} grant={grant} title={listing.title} locale={locale} />

      <div className="shared-intro pt-5 sm:pt-6">
        <div className="shared-meta mb-3">
          <div className="shared-meta-kind">
            <span className="shared-offer-tag">{offer}</span>
            <span className="shared-property-type">{type}</span>
          </div>
          <span className="shared-meta-status" data-status={listing.status}>
            {t(locale, listing.status[0].toUpperCase() + listing.status.slice(1))}
          </span>
        </div>
        <div className={`shared-intro-main ${listing.showPrice ? "has-price" : ""}`}>
          <div className="min-w-0">
            {showBrokerHeading ? <h2 className="shared-property-title"><bdi>{listing.title}</bdi></h2> :
              <h1 className="shared-property-title"><bdi>{listing.title}</bdi></h1>}
            {location && <p className="shared-location"><MapPin size={15} aria-hidden="true" /><bdi>{location}</bdi></p>}
          </div>
          {listing.showPrice && <section className="shared-intro-price min-w-0" aria-labelledby="price-heading">
            <h2 id="price-heading" className="sr-only">{t(locale, "Price")}</h2>
            <dl className="shared-price-list">
              {listing.offerType !== "rent" && <div className="min-w-0">
                <dt>{t(locale, listing.offerType === "share" ? "Share" : "Sale price")}{listing.saleState === "sold" && <> &middot; {t(locale, "Sold")}</>}</dt>
                <dd className="shared-price-amount">{formatPrice(listing.salePrice, listing.saleCurrency)}</dd>
              </div>}
              {(listing.offerType === "rent" || listing.offerType === "both") && <div className="min-w-0">
                <dt>{locale === "ar" ? `إيجار لمدة ${term}` : `Rent for ${term}`}{listing.rentState === "rented" && <> &middot; {t(locale, "Rented")}</>}</dt>
                <dd className="shared-price-amount">{formatPrice(listing.rentPrice, listing.rentCurrency)}</dd>
              </div>}
            </dl>
          </section>}
        </div>
      </div>

      {highlights.length > 0 && <section className="mt-8 sm:mt-10" aria-labelledby="highlights-heading">
        <h2 id="highlights-heading" className="shared-section-label mb-3">{t(locale, "Property overview")}</h2>
        <dl className={`shared-highlights grid ${highlights.length === 1 ? "grid-cols-1" : "grid-cols-2"} sm:grid-cols-4`}>
          {highlights.map((item) => <div key={item.label}>
            <dt>{t(locale, item.label)}</dt>
            <dd className="break-words">{item.value}</dd>
          </div>)}
        </dl>
      </section>}

      <div className="mt-6 min-w-0 sm:mt-9">
          <section aria-labelledby="details-heading">
            <h2 id="details-heading" className="shared-section-title">{t(locale, "Property details")}</h2>
            <dl className="mt-1 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
              {specifications.map((item) => <div key={item.label} className="flex min-w-0 justify-between gap-4 border-b border-[var(--ui-border)] py-3 text-sm">
                <dt className="text-[var(--ui-text-secondary)]">{t(locale, item.label)}</dt>
                <dd className="max-w-[60%] break-words text-end font-medium">{item.value}</dd>
              </div>)}
            </dl>
          </section>

          {listing.description.trim() && <section className="mt-8" aria-labelledby="notes-heading">
            <h2 id="notes-heading" className="shared-section-title">{t(locale, "Notes")}</h2>
            <p className="shared-description mt-4 whitespace-pre-wrap break-words">{listing.description}</p>
          </section>}

          {listing.latitude !== null && listing.longitude !== null &&
            <SharedPropertyPin latitude={listing.latitude} longitude={listing.longitude} parcelGeometry={listing.parcelGeometry} />}
      </div>
    </article>
  </main>;
}
