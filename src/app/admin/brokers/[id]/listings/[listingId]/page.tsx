import Link from "next/link";
import Image from "next/image";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AdminActionError, inspectBrokerListing, listAdminListingImages } from "@/lib/admin-service";
import { extraFields } from "@/lib/listing-extras";
import type { PropertyType } from "@/lib/listing-service";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { AdminHeader } from "@/components/admin-header";

export default async function AdminListingPage({ params }: { params: Promise<{ id: string; listingId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const { id, listingId } = await params;
  const locale = await getLocale();
  let listing: ReturnType<typeof inspectBrokerListing>;
  try {
    listing = inspectBrokerListing(session.user.id, id, listingId);
  } catch (error) {
    if (error instanceof AdminActionError) notFound();
    throw error;
  }
  const images = listAdminListingImages(session.user.id, id, listingId);
  const extras = listing.extrasJson ? JSON.parse(listing.extrasJson) as Record<string, string | number | boolean> : {};
  return <div className="workspace-shell">
    <AdminHeader />
    <main className="workspace-main">
    <div className="workspace-heading"><div>
      <Link href={`/admin/brokers/${id}`} className="workspace-kicker hover:underline">{listing.organizationName} | {t(locale, "Listings")}</Link>
      <h1 className="workspace-title break-words">{listing.title}</h1>
      <p className="workspace-subtitle">{t(locale, "Read-only inspection")} | {t(locale, listing.status[0].toUpperCase() + listing.status.slice(1))} | {t(locale, listing.offerType === "both" ? "Sale and rent" : listing.offerType === "share" ? "Share" : listing.offerType === "sale" ? "Sale" : "Rent")}</p>
    </div></div>
    {images.length > 0 && <div className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {images.map((image, index) => <div key={image.id} className="relative aspect-[4/3] overflow-hidden rounded-md bg-white">
        <Image src={`/api/admin/brokers/${id}/listings/${listingId}/images/${image.id}`} alt={`Property photo ${index + 1}`}
          fill unoptimized sizes="(max-width: 640px) 50vw, 280px" className="object-cover" />
      </div>)}
    </div>}
    <dl className="mt-8 grid gap-6 border-y border-[var(--ui-border)] py-6 sm:grid-cols-2">
      <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Type")}</dt><dd>{t(locale, listing.propertyType[0].toUpperCase() + listing.propertyType.slice(1))}</dd></div>
      {listing.offerType !== "rent" && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, listing.offerType === "share" ? "Share price" : "Sale price")}</dt><dd>{listing.salePrice?.toLocaleString() ?? t(locale, "On request")} {listing.saleCurrency ?? ""} | {t(locale, listing.saleState === "sold" ? "Sold" : "Available")}</dd></div>}
      {(listing.offerType === "rent" || listing.offerType === "both") && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Rent price")}</dt><dd>{listing.rentPrice?.toLocaleString() ?? t(locale, "On request")} {listing.rentCurrency ?? ""} / {listing.rentTermMonths ?? 1} {t(locale, "months")} | {t(locale, listing.rentState === "rented" ? "Rented" : "Available")}</dd></div>}
      <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Area")}</dt><dd>{listing.areaSquareMeters ?? "-"} m2</dd></div>
      <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Location")}</dt><dd>{listing.locationText || "-"}</dd></div>
      {listing.latitude !== null && listing.longitude !== null && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "دبوس الخريطة" : "Map pin"}</dt>
        <dd>{listing.latitude.toFixed(6)}, {listing.longitude.toFixed(6)}</dd></div>}
      <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Contact")}</dt><dd>{listing.contactName} {listing.contactPhone}</dd></div>
      {listing.ownerName && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Owner name (optional)")}</dt><dd>{listing.ownerName}</dd></div>}
      {listing.ownerPhone && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Owner phone (optional)")}</dt><dd>{listing.ownerPhone}</dd></div>}
      {listing.contactWhatsapp && <div><dt className="text-xs text-[var(--ui-text-secondary)]">WhatsApp</dt><dd>{listing.contactWhatsapp}</dd></div>}
      {listing.contactEmail && <div><dt className="text-xs text-[var(--ui-text-secondary)]">Email</dt><dd>{listing.contactEmail}</dd></div>}
      {listing.landUse && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Land use")}</dt><dd>{listing.landUse}</dd></div>}
      {listing.bedrooms !== null && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Bedrooms")}</dt><dd>{listing.bedrooms}</dd></div>}
      {listing.bathrooms !== null && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Bathrooms")}</dt><dd>{listing.bathrooms}</dd></div>}
      {listing.floor !== null && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Floor")}</dt><dd>{listing.floor}</dd></div>}
      {listing.floorCount !== null && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Floors")}</dt><dd>{listing.floorCount}</dd></div>}
      {extraFields[listing.propertyType as PropertyType]?.map((field) => {
        const value = extras[field.key];
        return value === undefined || value === false ? null : <div key={field.key}>
          <dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, field.label)}</dt><dd>{value === true ? t(locale, "Yes") : value}</dd>
        </div>;
      })}
      {listing.description.trim() && <div className="sm:col-span-2"><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Notes")}</dt><dd className="whitespace-pre-wrap">{listing.description}</dd></div>}
    </dl>
    </main>
  </div>;
}
