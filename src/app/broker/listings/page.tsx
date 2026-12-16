import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { listListingsForUser, type ListingStatus } from "@/lib/listing-service";
import { BrokerHeader } from "@/components/broker-header";
import { ListingSummaryRow } from "@/components/listing-summary-row";
import { ListingFilters } from "@/components/listing-filters";
import { QuickShareButton } from "@/components/quick-share-button";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { Plus } from "lucide-react";

const statuses = new Set(["available", "sold", "rented", "archived"]);

export default async function ListingsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; publication?: string; page?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const locale = await getLocale();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const status = typeof params.status === "string" && statuses.has(params.status)
    ? params.status as ListingStatus : "all";
  const publication = params.publication === "draft" || params.publication === "published" ? params.publication : "all";
  const result = listListingsForUser(session.user.id, query, status, Number(params.page ?? "1"), publication);
  const pageHref = (page: number) => `/broker/listings?${new URLSearchParams({ q: query, status, publication, page: String(page) })}`;

  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading">
        <div><Link href="/broker" className="workspace-kicker hover:underline">{t(locale, "Broker workspace")}</Link>
          <h1 className="workspace-title">{t(locale, "Listings")}</h1>
          <p className="workspace-subtitle">{result.count.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} {locale === "ar" ? "عقارات" : result.count === 1 ? "listing" : "listings"}</p></div>
        {access.state === "active" && <Link href="/broker/listings/new" className="hidden min-h-11 items-center gap-2 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] sm:inline-flex"><Plus size={17} aria-hidden="true" />{t(locale, "New listing")}</Link>}
      </div>
      <ListingFilters query={query} status={status} publication={publication} />
      {result.items.length === 0 ? <p className="workspace-empty mt-4">{t(locale, "No listings found.")}</p> :
        <ul className="mt-4 border-y border-[var(--ui-border)] bg-white">
          {result.items.map((listing) => <ListingSummaryRow key={listing.id} listing={listing}
            href={`/broker/listings/${listing.id}`} locale={locale}
            imageSrc={listing.coverImageId ? `/api/broker/listings/${listing.id}/images/${listing.coverImageId}` : null}
            action={<QuickShareButton listingId={listing.id} title={listing.title}
              publicationState={listing.publicationState} version={listing.version} status={listing.status}
              hasPhoto={Boolean(listing.coverImageId)} dataVersion={listing.dataVersion}
              readOnly={access.state !== "active"} />} />)}
        </ul>}
      {result.pageCount > 1 && <nav className="mt-6 flex items-center justify-between gap-4 text-sm" aria-label="Listing pages">
        {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="font-medium text-[var(--ui-primary)]">{t(locale, "Previous")}</Link> : <span />}
        <span>{t(locale, "Page")} {result.page} {t(locale, "of")} {result.pageCount}</span>
        {result.page < result.pageCount ? <Link href={pageHref(result.page + 1)} className="font-medium text-[var(--ui-primary)]">{t(locale, "Next")}</Link> : <span />}
      </nav>}
    </main>
  </div>;
}
