import Link from "next/link";
import { consumeShareLink } from "@/lib/share-service";
import { ClientListing } from "@/components/client-listing";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { PublicHeader } from "@/components/public-header";

export const dynamic = "force-dynamic";

export default async function SharedListingPage({ params }: { params: Promise<{ token: string }> }) {
  const locale = await getLocale();
  const { token } = await params;
  const shared = consumeShareLink(token);
  if (!shared) return <>
    <PublicHeader />
    <main className="access-content">
      <h1>{t(locale, "Link unavailable")}</h1>
      <p className="mt-3 text-sm text-[var(--ui-text-secondary)]">{t(locale, "This listing link has expired or is no longer available.")}</p>
      <Link href="/" className="ui-button mt-6">{t(locale, "Home")}</Link>
    </main>
  </>;

  const { listing, imageIds, grant } = shared;
  return <ClientListing listing={listing} locale={locale}
    images={imageIds.map(id => `/api/share/images/${id}?grant=${grant}`)}
    brokerPhoto={listing.brokerPhotoAvailable ? `/api/share/broker-photo?grant=${grant}` : null} />;
}
