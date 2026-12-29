import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { isSuperAdmin } from "@/lib/admin-service";
import { listListingsForUser } from "@/lib/listing-service";
import { BrokerSetup } from "@/components/broker-setup";
import { BrokerHeader } from "@/components/broker-header";
import { ListingSummaryRow } from "@/components/listing-summary-row";
import { QuickShareButton } from "@/components/quick-share-button";
import { getLocale } from "@/lib/locale-server";
import { t, type Locale } from "@/lib/locale";
import { getBrokerDashboard, type BrokerDashboard } from "@/lib/broker-dashboard-service";
import { listOrdersForUser } from "@/lib/order-service";
import { Plus } from "lucide-react";
import { WorkspaceMetrics } from "@/components/workspace-metrics";

const activityLabels: Record<string, string> = {
  "listing.created": "Listing created",
  "listing.updated": "Listing updated",
  "listing.published": "Listing published",
  "listing.status_changed": "Listing status changed",
  "listing.image_added": "Photo added",
  "share.created": "Client link created",
  "share.revoked": "Client link revoked",
};

function ActivityItem({ event, locale }: { event: BrokerDashboard["activity"][number]; locale: Locale }) {
  const date = new Date(event.createdAt.includes("T") ? event.createdAt : `${event.createdAt.replace(" ", "T")}Z`);
  return <li className="workspace-activity-row">
    <div className="min-w-0">
      <p className="text-sm font-medium">{t(locale, activityLabels[event.action] ?? event.action)}</p>
      <Link href={`/broker/listings/${event.listingId}`} className="mt-0.5 block truncate text-sm text-[var(--ui-primary)] hover:underline" title={event.title}>{event.title}</Link>
    </div>
    <time dateTime={date.toISOString()} className="text-xs text-[var(--ui-text-secondary)]">
      {new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", { day: "numeric", month: "short", year: "numeric" }).format(date)}
    </time>
  </li>;
}

export default async function BrokerPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (isSuperAdmin(session.user.id)) redirect("/admin");
  const locale = await getLocale();
  const access = getBrokerAccess(session.user.id);
  const hasListings = access.state === "active" || access.state === "expired";
  const overview = hasListings ? db.prepare(`
    SELECT count(*) AS total,
      count(*) FILTER (WHERE status = 'available') AS available,
      count(*) FILTER (WHERE publication_state = 'published') AS published,
      count(*) FILTER (WHERE publication_state = 'draft') AS drafts
    FROM listings WHERE organization_id = ?
  `).get(access.organizationId) as { total: number; available: number; published: number; drafts: number } : null;
  const recent = hasListings ? listListingsForUser(session.user.id, "", "all", 1).items.slice(0, 4) : [];
  const dashboard = hasListings ? getBrokerDashboard(access.organizationId) : null;
  const orders = hasListings ? listOrdersForUser(session.user.id, "", 1) : null;
  const attentionCount = dashboard ? dashboard.needsPhotos.length + dashboard.expiringLinks.length : 0;

  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state === "active" || access.state === "expired" ? access.state : "other"} />
    <main className="workspace-main">
      <div className={hasListings ? "workspace-heading workspace-welcome" : "workspace-heading"}>
        <div>
          <p className="workspace-kicker">{hasListings ? t(locale, "Broker workspace") : session.user.loginPhone || session.user.email}</p>
          <h1 className="workspace-title"><bdi>{hasListings ? access.organizationName : t(locale, "Broker workspace")}</bdi></h1>
          {access.state === "active" && dashboard && (attentionCount > 0 ?
            <a href="#attention-heading" className="workspace-welcome-summary">{attentionCount.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} {t(locale, "Items needing attention")}</a> :
            <p className="workspace-welcome-summary">{t(locale, "All caught up.")}</p>)}
        </div>
        {access.state === "active" && <Link href="/broker/listings/new" className="ui-button"><Plus size={17} aria-hidden="true" />{t(locale, "New listing")}</Link>}
      </div>

      {access.state === "none" && <section className="mt-10 border-t border-[var(--ui-border)] pt-8">
        <h2 className="text-lg font-semibold">{t(locale, "Request broker access")}</h2>
        <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">{t(locale, "Your organization must be approved before you can manage listings.")}</p>
        <BrokerSetup />
      </section>}
      {access.state === "pending" && <section className="mt-10 border-t border-[var(--ui-border)] pt-8">
        <h2 className="text-lg font-semibold">{t(locale, "Approval pending")}</h2>
        <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">{access.organizationName}: {t(locale, "Awaiting platform review.")}</p>
      </section>}
      {(access.state === "suspended" || access.state === "banned") && <section className="mt-10 border-t border-[var(--ui-border)] pt-8">
        <h2 className="text-lg font-semibold">{t(locale, "Access unavailable")}</h2>
        <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">{t(locale, "Contact platform support about your organization.")}</p>
      </section>}
      {access.state === "expired" && <section className="workspace-subscription-notice">
        <h2 className="text-sm font-semibold">{t(locale, "Subscription inactive")}</h2>
        <p className="text-sm text-[var(--ui-warning)]">{t(locale, "Your listings remain available to view. Contact platform support to renew editing and sharing access.")}</p>
      </section>}

      {overview && <>
        <section className="workspace-section workspace-dashboard-metrics" aria-labelledby="portfolio-heading">
          <h2 id="portfolio-heading" className="sr-only">{t(locale, "Portfolio overview")}</h2>
          <WorkspaceMetrics locale={locale} items={[
            { label: t(locale, "Total listings"), value: overview.total, href: "/broker/listings" },
            { label: t(locale, "Available"), value: overview.available, accent: "green", href: "/broker/listings?status=available" },
            { label: t(locale, "Published"), value: overview.published, accent: "orange", href: "/broker/listings?publication=published" },
            { label: t(locale, "Drafts"), value: overview.drafts, href: "/broker/listings?publication=draft" },
          ]} />
        </section>
        <div className={`workspace-dashboard-grid workspace-broker-grid ${access.state === "active" && dashboard ? "" : "workspace-broker-grid--single"}`}>
        <section className="workspace-section workspace-dashboard-recent" aria-labelledby="recent-listings-heading">
          <div className="workspace-section-head">
            <h2 id="recent-listings-heading" className="workspace-section-title">{t(locale, "Recent listings")}</h2>
            <Link href="/broker/listings" className="text-sm font-semibold text-[var(--ui-primary)] hover:underline">{t(locale, "View all listings")}</Link>
          </div>
          {recent.length === 0 ? <p className="workspace-empty">{t(locale, "No listings yet.")}</p> :
            <ul className="workspace-recent-list">{recent.map((listing) => <ListingSummaryRow key={listing.id} dashboard
              listing={listing} locale={locale} headingLevel={3} href={`/broker/listings/${listing.id}`}
              imageSrc={listing.coverImageId ? `/api/broker/listings/${listing.id}/images/${listing.coverImageId}` : null}
              action={<QuickShareButton listingId={listing.id} title={listing.title} compact
                publicationState={listing.publicationState} version={listing.version} status={listing.status}
                hasPhoto={Boolean(listing.coverImageId)} dataVersion={listing.dataVersion}
                readOnly={access.state !== "active"} />} />)}</ul>}
        </section>
        {access.state === "active" && dashboard &&
          <section className="workspace-section workspace-dashboard-panel workspace-dashboard-attention" aria-labelledby="attention-heading">
            <div className="workspace-section-head"><h2 id="attention-heading" className="workspace-section-title">{t(locale, "Needs attention")}</h2>
              {attentionCount > 0 && <span className="ui-badge ui-badge--warning">{attentionCount}</span>}</div>
            {attentionCount === 0 ?
              <p className="workspace-empty">{t(locale, "All caught up.")}</p> :
            <ul className="divide-y divide-[var(--ui-border)] border-t border-[var(--ui-border)] bg-white">
              {dashboard.needsPhotos.map((item) => <li key={`photo:${item.id}`}>
                <Link href={`/broker/listings/${item.id}#photos-heading`} className="block px-1 py-3 text-sm hover:bg-[var(--ui-page)]">
                  <span className="block break-words font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-xs text-[var(--ui-text-secondary)]">{t(locale, "Add photos")}</span>
                </Link>
              </li>)}
              {dashboard.expiringLinks.map((item) => <li key={`link:${item.listingId}:${item.expiresAt}`}>
                <Link href={`/broker/listings/${item.listingId}#share-heading`} className="block px-1 py-3 text-sm hover:bg-[var(--ui-page)]">
                  <span className="block break-words font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-xs text-[var(--ui-text-secondary)]">
                    {t(locale, "Link expires soon")} · <time dateTime={item.expiresAt}>{new Date(item.expiresAt).toLocaleDateString(locale === "ar" ? "ar-SY" : "en-US")}</time>
                  </span>
                </Link>
              </li>)}
            </ul>}
          </section>}
        </div>
        <div className="workspace-dashboard-bottom">
        <section className="workspace-section" aria-labelledby="recent-orders-heading">
          <div className="workspace-section-head">
            <h2 id="recent-orders-heading" className="workspace-section-title">{t(locale, "Orders")}</h2>
            <Link href="/broker/orders" className="text-sm font-semibold text-[var(--ui-primary)] hover:underline">{t(locale, "Orders")} ({orders?.count ?? 0})</Link>
          </div>
          {orders?.items.length ? <ul className="divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)] bg-white">
            {orders.items.slice(0, 3).map((order) => <li key={order.id}>
              <Link href={`/broker/orders/${order.id}`} className="block min-w-0 px-3 py-3 hover:bg-[var(--ui-primary-subtle)]">
                <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="min-w-0 break-words text-sm font-semibold">{order.listingName}</span>
                  <span className="text-xs text-[var(--ui-text-secondary)]">{order.clientName || order.ownerName}</span>
                </span>
                <span className="mt-1 block line-clamp-2 break-words text-xs text-[var(--ui-text-secondary)]">{order.requestText}</span>
              </Link>
            </li>)}
          </ul> : <p className="workspace-dashboard-empty-line">{t(locale, "No orders found.")}</p>}
        </section>
        {dashboard && dashboard.activity.length > 0 && <section className="workspace-section" aria-labelledby="activity-heading">
          <h2 id="activity-heading" className="workspace-section-title">{t(locale, "Recent activity")}</h2>
          <ol className="workspace-activity-list">
            {dashboard.activity.slice(0, 3).map((event) => <ActivityItem key={event.id} event={event} locale={locale} />)}
          </ol>
          {dashboard.activity.length > 3 && <details className="workspace-activity-more">
            <summary><span className="when-closed">{t(locale, "Show more activity")}</span><span className="when-open">{t(locale, "Show less activity")}</span></summary>
            <ol className="workspace-activity-list" start={4}>
              {dashboard.activity.slice(3).map((event) => <ActivityItem key={event.id} event={event} locale={locale} />)}
            </ol>
          </details>}
        </section>}
        </div>
      </>}
    </main>
  </div>;
}
