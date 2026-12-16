import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getListingForUser } from "@/lib/listing-service";
import { BrokerHeader } from "@/components/broker-header";
import { ListingForm } from "@/components/listing-form";
import { PublicationBadge } from "@/components/publication-badge";
import { PhotoManager } from "@/components/photo-manager";
import { DocumentManager } from "@/components/document-manager";
import { listListingDocuments } from "@/lib/listing-document-service";
import { listListingImages } from "@/lib/image-service";
import { listShareLinksForUser } from "@/lib/share-service";
import { ShareManager } from "@/components/share-manager";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { ClipboardList } from "lucide-react";

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const locale = await getLocale();
  const { id } = await params;
  const listing = getListingForUser(session.user.id, id);
  if (!listing) notFound();
  const images = listListingImages(session.user.id, id);
  const documents = listListingDocuments(session.user.id, id);
  const shareLinks = listShareLinksForUser(session.user.id, id);
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading">
        <div className="min-w-0"><Link href="/broker/listings" className="workspace-kicker hover:underline">{t(locale, "Listings")}</Link>
          <h1 className="workspace-title break-words">{listing.title}</h1>
          <p className="workspace-subtitle">{listing.locationText}</p>
        </div>
        {access.state === "active" && <Link href={`/broker/orders/new?listingId=${listing.id}`}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--ui-border)] bg-white px-3 text-sm font-semibold text-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)]">
          <ClipboardList size={17} aria-hidden="true" />{t(locale, "New order")}</Link>}
      </div>
      {access.state === "expired" && <p className="mt-5 border-y border-[var(--ui-border)] py-4 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "انتهى الاشتراك. يمكنك عرض هذا العقار فقط، وتبقى روابط العملاء الحالية حتى انتهاء صلاحيتها." : "Subscription expired. This listing is read-only; existing client links continue until they expire."}</p>}
      {access.state === "active" ? <ListingForm initial={listing} /> : <dl className="mt-7 grid gap-4 border-y border-[var(--ui-border)] bg-white p-4 sm:grid-cols-2 sm:p-6">
        <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Status")}</dt><dd className="flex flex-wrap items-center gap-2"><PublicationBadge state={listing.publicationState} locale={locale} />{t(locale, listing.status[0].toUpperCase() + listing.status.slice(1))}</dd></div>
        <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Offer")}</dt><dd>{t(locale, listing.offerType === "both" ? "Sale and rent" : listing.offerType === "share" ? "Share" : listing.offerType === "sale" ? "Sale" : "Rent")}</dd></div>
        <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Price")}</dt><dd>{listing.priceAmount?.toLocaleString() ?? t(locale, "On request")} {listing.currency ?? ""}</dd></div>
        <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Area")}</dt><dd>{listing.areaSquareMeters ?? "-"} m2</dd></div>
        <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Location")}</dt><dd>{listing.locationText || "-"}</dd></div>
        <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Contact")}</dt><dd>{listing.contactName} {listing.contactPhone}</dd></div>
        {listing.ownerName && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Owner name (optional)")}</dt><dd>{listing.ownerName}</dd></div>}
        {listing.ownerPhone && <div><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Owner phone (optional)")}</dt><dd>{listing.ownerPhone}</dd></div>}
        <div className="sm:col-span-2"><dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, "Description")}</dt><dd className="whitespace-pre-wrap">{listing.description}</dd></div>
      </dl>}
      <PhotoManager listingId={listing.id} initial={images} readOnly={access.state === "expired"} />
      <DocumentManager listingId={listing.id} initial={documents} readOnly={access.state === "expired"} />
      <ShareManager listingId={listing.id} initial={shareLinks} readOnly={access.state === "expired"} published={listing.publicationState === "published"} />
    </main>
  </div>;
}
