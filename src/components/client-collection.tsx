import Image from "next/image";
import { ArrowLeft, ArrowUpRight, Phone } from "lucide-react";
import { collectionTitle } from "@/lib/collections";
import type { publicCollection } from "@/lib/collection-service";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { LocaleSwitcher } from "./locale-switcher";
import { ClientListing } from "./client-listing";

export async function ClientCollection({ collection, selected, base, preview }: {
  collection: ReturnType<typeof publicCollection>; selected?: string; base: string; preview?: boolean;
}) {
  const locale = await getLocale();
  const ar = locale === "ar";
  const title = collectionTitle(collection?.title ?? "", ar);
  const item = selected && collection?.items.find(entry => entry.id === selected);
  const first = collection?.items[0];
  // Only promote a common contact if every visible property permits it.
  const broker = !selected && first && first.listing.contactName && collection?.items.every(({ listing }) =>
    listing.showContact && listing.contactName === first.listing.contactName &&
    listing.contactPhone === first.listing.contactPhone) ? first : null;
  const banner = preview && <p className="bg-primary-subtle p-2 text-center text-sm font-medium text-primary">
    {ar ? "معاينة خاصة · لم يتم إنشاء رابط" : "Private preview · No link created"}</p>;
  const back = selected && collection && <a href={base}
    className="flex min-h-12 items-center justify-center gap-2 bg-primary-subtle px-4 font-semibold text-primary">
    <ArrowLeft size={17} className="shrink-0 rtl:rotate-180" /><span className="truncate">{title}</span>
  </a>;
  if (item) return <>{banner}{back}<ClientListing {...item} locale={locale} /></>;

  return <main className="min-h-screen bg-[var(--ui-page)] pb-12">
    {banner}{back}
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
        <Image src="/logo.png" width={142} height={44} alt="Mapivu" className="h-8 w-auto" priority />
        <LocaleSwitcher />
      </div>
    </header>
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-8 sm:pt-9">
      {!collection ? <>
        <h1 className="text-2xl font-bold">{t(locale, "Link unavailable")}</h1>
        <p className="mt-2 text-muted">{ar ? "انتهت صلاحية الرابط أو تم إلغاؤه." : "This collection has expired or is no longer available."}</p>
      </> : selected || !collection.items.length ?
        <h1 className="text-xl font-semibold">{ar ? "لا توجد عقارات متاحة هنا حالياً." : "No properties are available here right now."}</h1> : <>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="min-w-0 text-2xl font-bold wrap-anywhere sm:text-3xl"><bdi>{title}</bdi></h1>
          {broker && <div className="flex min-w-0 items-center gap-3">
            {broker.brokerPhoto && <Image unoptimized src={broker.brokerPhoto} width={44} height={44} className="size-11 rounded-full object-cover" alt="" />}
            <bdi className="min-w-0 font-semibold wrap-anywhere">{broker.listing.contactName}</bdi>
            {broker.listing.contactPhone && <a className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white"
              href={`tel:${broker.listing.contactPhone}`} title={t(locale, "Call broker")} aria-label={t(locale, "Call broker")}><Phone size={18} /></a>}
          </div>}
        </div>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {collection.items.map(({ id, listing: l, images }, index) => <li key={id} className="min-w-0">
            <a href={`${base}${preview ? "&" : "?"}property=${encodeURIComponent(id)}`}
              className="block h-full overflow-hidden rounded-2xl border border-line bg-white hover:border-primary">
              <div className="relative aspect-[16/10] bg-primary-subtle">
                {images[0] && <Image src={images[0]} alt="" fill unoptimized priority={index === 0} className="object-cover" />}
              </div>
              <div className="space-y-2 p-4">
                <h2 className="flex items-start justify-between gap-2 text-lg font-semibold">
                  <bdi className="wrap-anywhere">{l.title}</bdi><ArrowUpRight size={18} className="mt-1 shrink-0 text-primary rtl:-rotate-90" />
                </h2>
                <p className="text-sm text-muted wrap-anywhere"><bdi>{l.locationText}</bdi></p>
                <p className="text-sm">{t(locale, l.offerType === "both" ? "Sale and rent" : l.offerType === "rent" ? "For rent" : l.offerType === "share" ? "Share" : "For sale")}
                  {l.areaSquareMeters !== null && <> · <bdi>{l.areaSquareMeters.toLocaleString("en-US")} {ar ? "م²" : "m²"}</bdi></>}</p>
                {l.salePrice !== null && <p className="font-semibold text-primary">{t(locale, l.offerType === "share" ? "Share" : "Sale")} <bdi>{l.salePrice.toLocaleString("en-US")} {l.saleCurrency}</bdi></p>}
                {l.rentPrice !== null && <p className="font-semibold text-primary">{t(locale, "Rent")} <bdi>{l.rentPrice.toLocaleString("en-US")} {l.rentCurrency}</bdi> / {l.rentTermMonths} {t(locale, l.rentTermMonths === 1 ? "month" : "months")}</p>}
              </div>
            </a>
          </li>)}
        </ul>
      </>}
    </div>
  </main>;
}
