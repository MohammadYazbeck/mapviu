import Image from "next/image";
import { consumeShareLink } from "@/lib/share-service";
import { ClientListing } from "@/components/client-listing";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { LocaleSwitcher } from "@/components/locale-switcher";

export const dynamic = "force-dynamic";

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
  return <ClientListing listing={listing} locale={locale}
    images={imageIds.map(id => `/api/share/images/${id}?grant=${grant}`)}
    brokerPhoto={listing.brokerPhotoAvailable ? `/api/share/broker-photo?grant=${grant}` : null} />;
}
