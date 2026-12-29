import Link from "next/link";
import Image from "next/image";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getListingForUser } from "@/lib/listing-service";
import { BrokerHeader } from "@/components/broker-header";
import { ListingForm } from "@/components/listing-form";
import { ListingModified } from "@/components/listing-modified";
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

export default async function ListingPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ fromMap?: string; filters?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const locale = await getLocale();
  const { id } = await params;
  const { fromMap, filters } = await searchParams;
  const back = typeof filters === "string" && filters ? "?" + new URLSearchParams(filters).toString() : "";
  const listing = getListingForUser(session.user.id, id);
  if (!listing) notFound();
  const images = listListingImages(session.user.id, id);
  const documents = listListingDocuments(session.user.id, id);
  const shareLinks = listShareLinksForUser(session.user.id, id);
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="mb-3 flex items-center justify-between gap-3">
        {fromMap === "1"
          ? <Link href="/" className="workspace-kicker hover:underline">{t(locale, "Back to map")}</Link>
          : <Link href={"/broker/listings" + back} className="workspace-kicker hover:underline">{t(locale, "Listings")}</Link>}
        {access.state === "active" && <Link href={`/broker/orders/new?listingId=${listing.id}`}
          className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[var(--ui-primary)] hover:underline">
          <ClipboardList size={17} aria-hidden="true" />{t(locale, "New order")}</Link>}
      </div>
      <div className="flex min-w-0 items-center gap-4">
        {listing.coverImageId && <Image src={`/api/broker/listings/${listing.id}/images/${listing.coverImageId}`}
          width={112} height={88} alt="" unoptimized className="size-16 shrink-0 rounded-xl object-cover sm:h-24 sm:w-32" />}
        <div className="min-w-0">
          <h1 className="workspace-title wrap-anywhere"><bdi>{listing.title}</bdi></h1>
          <p className="workspace-subtitle wrap-anywhere"><bdi>{listing.locationText}</bdi></p>
          {access.state === "expired" && <ListingModified updatedAt={listing.updatedAt} locale={locale} />}
        </div>
      </div>
      {access.state === "expired" && <p className="mt-5 border-y border-[var(--ui-border)] py-4 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "انتهى الاشتراك. يمكنك عرض هذا العقار فقط، وتبقى روابط العملاء الحالية حتى انتهاء صلاحيتها." : "Subscription expired. This listing is read-only; existing client links continue until they expire."}</p>}
      {access.state === "active" ? <ListingForm initial={listing}>
        <PhotoManager listingId={listing.id} initial={images} />
        <DocumentManager listingId={listing.id} initial={documents} />
      </ListingForm> : <dl className="mt-7 grid gap-4 border-y border-[var(--ui-border)] bg-white p-4 sm:grid-cols-2 sm:p-6">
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
      {access.state === "expired" && <>
        <PhotoManager listingId={listing.id} initial={images} readOnly />
        <DocumentManager listingId={listing.id} initial={documents} readOnly />
      </>}
      <ShareManager key={listing.version} listingId={listing.id} initial={shareLinks} readOnly={access.state === "expired"} published={listing.publicationState === "published"} />
    </main>
  </div>;
}
