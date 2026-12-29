import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { searchListingsForUser } from "@/lib/listing-service";
import { BrokerHeader } from "@/components/broker-header";
import { ListingSummaryRow } from "@/components/listing-summary-row";
import { ListingFilters } from "@/components/listing-filters";
import { QuickShareButton } from "@/components/quick-share-button";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { Plus } from "lucide-react";
import { ListingTabs } from "@/components/listing-tabs";

import { parseFilters, filterQuery } from "@/lib/listing-filters";
import { exchangeRate } from "@/lib/exchange-rate";

export default async function ListingsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const locale = await getLocale();
  const params = await searchParams;
  const filters = parseFilters(params);
  const rate = exchangeRate()?.rate;
  const result = searchListingsForUser(session.user.id, filters, Number(params.page), rate);
  const query = filterQuery(filters);
  function pageQuery(page: number) {
    const search = new URLSearchParams(query);
    if (page > 1) search.set("page", String(page));
    return search.toString();
  }
  const pageHref = (page: number) => "/broker/listings?" + pageQuery(page);
  const back = pageQuery(result.page);

  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading">
        <div><Link href="/broker" className="workspace-kicker hover:underline">{t(locale, "Broker workspace")}</Link>
          <h1 className="workspace-title">{t(locale, "Listings")}</h1>
          <p className="workspace-subtitle">{result.count.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} {locale === "ar" ? "عقارات" : result.count === 1 ? "listing" : "listings"}</p></div>
        {access.state === "active" && <Link href="/broker/listings/new" className="hidden min-h-11 items-center gap-2 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] sm:inline-flex"><Plus size={17} aria-hidden="true" />{t(locale, "New listing")}</Link>}
      </div>
      <ListingTabs ar={locale === "ar"} create={access.state === "active"} />
      <ListingFilters key={query} initial={filters} rate={rate} />
      {result.items.length === 0 ? <p className="workspace-empty mt-4">{t(locale, "No listings found.")}</p> :
        <ul className="mt-4 border-y border-[var(--ui-border)] bg-white">
          {result.items.map((listing) => <ListingSummaryRow key={listing.id} listing={listing}
            href={`/broker/listings/${listing.id}${back ? "?filters=" + encodeURIComponent(back) : ""}`} locale={locale} rate={rate}
            imageSrc={listing.coverImageId ? `/api/broker/listings/${listing.id}/images/${listing.coverImageId}` : null}
            action={<QuickShareButton compact listingId={listing.id} title={listing.title}
              publicationState={listing.publicationState} version={listing.version} status={listing.status}
              hasPhoto={Boolean(listing.coverImageId)} dataVersion={listing.dataVersion}
              readOnly={access.state !== "active"} />} />)}
        </ul>}
      {result.pageCount > 1 && <nav className="mt-6 flex items-center justify-between gap-4 text-sm" aria-label={t(locale, "Listings")}>
        {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="font-medium text-[var(--ui-primary)]">{t(locale, "Previous")}</Link> : <span />}
        <span>{t(locale, "Page")} {result.page} {t(locale, "of")} {result.pageCount}</span>
        {result.page < result.pageCount ? <Link href={pageHref(result.page + 1)} className="font-medium text-[var(--ui-primary)]">{t(locale, "Next")}</Link> : <span />}
      </nav>}
    </main>
  </div>;
}
