import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getPlatformMetrics, isSuperAdmin, listOrganizations, listRecentAdminEvents } from "@/lib/admin-service";
import { AdminHeader } from "@/components/admin-header";
import { ExchangeRateSetting } from "@/components/exchange-rate-setting";
import { exchangeRate } from "@/lib/exchange-rate";
import { getLocale } from "@/lib/locale-server";
import { t, type Locale } from "@/lib/locale";
import { WorkspaceMetrics } from "@/components/workspace-metrics";
import { AdminPendingActions } from "@/components/admin-pending-actions";

type AdminEvent = ReturnType<typeof listRecentAdminEvents>[number];

function decisionLabel(locale: Locale, event: AdminEvent, previousStatus?: string) {
  switch (event.action) {
    case "organization.active": return t(locale, previousStatus === "suspended" ? "Reinstated" : "Approved");
    case "organization.banned": return t(locale, "Blocked");
    case "organization.suspended": return t(locale, "Suspended");
    case "organization.profile_updated": return t(locale, "Broker profile updated");
    case "subscription.extended": return t(locale, "Subscription extended");
    default: return t(locale, "Account updated");
  }
}

function decisionTime(locale: Locale, createdAt: string) {
  const date = new Date(createdAt.includes("T") ? createdAt : `${createdAt.replace(" ", "T")}Z`);
  const iso = date.toISOString();
  return {
    iso,
    label: locale === "ar" ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` :
      new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", hour12: false, timeZone: "UTC" }).format(date),
  };
}

export default async function AdminPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (!isSuperAdmin(session.user.id)) notFound();
  const locale = await getLocale();

  const organizations = listOrganizations(session.user.id);
  const events = listRecentAdminEvents(session.user.id);
  const metrics = getPlatformMetrics(session.user.id);
  const counts = {
    pending: organizations.filter((organization) => organization.status === "pending").length,
    active: organizations.filter((organization) => organization.status === "active").length,
    suspended: organizations.filter((organization) => organization.status === "suspended").length,
  };

  return <div className="workspace-shell">
    <AdminHeader />
    <main className="workspace-main">
      <div className="workspace-heading workspace-admin-heading workspace-admin-hero"><div>
        <p className="workspace-kicker">{t(locale, "Platform administration")}</p>
        <h1 className="workspace-title">{t(locale, "Admin workspace")}</h1>
        <p className="workspace-subtitle">{session.user.email}</p>
      </div></div>
      <WorkspaceMetrics locale={locale} items={[
        { label: t(locale, "Pending"), value: counts.pending, accent: "orange", href: "/admin/brokers?status=pending" },
        { label: t(locale, "Active"), value: counts.active, accent: "green", href: "/admin/brokers?status=active" },
        { label: t(locale, "Suspended"), value: counts.suspended, href: "/admin/brokers?status=suspended" },
        { label: t(locale, "Platform listings"), value: Object.values(metrics.listings).reduce((sum, count) => sum + count, 0) },
      ]} />

      <ExchangeRateSetting current={exchangeRate()} />
      <section className="workspace-section workspace-admin-queue" aria-labelledby="organizations-heading">
        <h2 id="organizations-heading" className="workspace-section-title">{t(locale, counts.pending > 0 ? "Pending approvals" : "Broker organizations")}</h2>
        {organizations.length === 0 ? <p className="mt-4 text-sm text-[var(--ui-text-secondary)]">{t(locale, "No brokers yet.")}</p> :
          <ul className="mt-3 divide-y divide-[var(--ui-border)] overflow-hidden rounded-lg border border-[var(--ui-border)] bg-white">
            {(counts.pending > 0 ? organizations.filter((organization) => organization.status === "pending") : organizations).slice(0, 5)
              .map((organization) => <li key={organization.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--ui-primary-subtle)] text-sm font-semibold text-[var(--ui-primary-hover)]">
                    {organization.name.trim().charAt(0).toLocaleUpperCase(locale)}
                  </span>
                  <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3 sm:justify-start sm:gap-5">
                    <h3 className="min-w-0 break-words text-sm font-semibold">{organization.name}</h3>
                    <Link href={`/admin/brokers/${organization.id}`} className="shrink-0 text-xs font-semibold text-[var(--ui-primary)] hover:underline">{t(locale, "View details")}</Link>
                  </div>
                  <p className="mt-1 break-words text-xs text-[var(--ui-text-secondary)]">{organization.ownerName}</p>
                  <p className="mt-0.5 break-all text-xs text-[var(--ui-text-secondary)]"><bdi dir="ltr">{organization.loginPhone || organization.ownerEmail}</bdi></p>
                  </div>
                </div>
                {organization.status === "pending" ?
                  <div className="border-t border-[var(--ui-border)] pt-3 sm:border-0 sm:pt-0"><AdminPendingActions organizationId={organization.id} organizationName={organization.name} /></div> :
                  <span className="text-xs font-medium text-[var(--ui-primary)]">{t(locale, organization.status[0].toUpperCase() + organization.status.slice(1))}</span>}
              </li>)}
          </ul>}
      </section>

      <div className="workspace-dashboard-grid workspace-admin-grid">
      <section className="workspace-section" aria-labelledby="listing-metrics-heading">
        <h2 id="listing-metrics-heading" className="workspace-section-title">{t(locale, "Platform listings")}</h2>
        <div className="workspace-admin-status-grid mt-3 grid grid-cols-2 overflow-hidden rounded-lg border border-[var(--ui-border)] bg-white">
          {(["available", "sold", "rented", "archived"] as const).map((status) => <div key={status} className="px-4 py-4">
            <p className="text-xl font-semibold tabular-nums">{metrics.listings[status]}</p>
            <p className="text-xs text-[var(--ui-text-secondary)]">{t(locale, status[0].toUpperCase() + status.slice(1))}</p>
          </div>)}
        </div>
      </section>

      <section className="workspace-section workspace-admin-decisions" aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="workspace-section-title scroll-mt-20">{t(locale, "Recent decisions")}</h2>
        {events.length === 0 ? <p className="mt-4 text-sm text-[var(--ui-text-secondary)]">{t(locale, "No decisions recorded yet.")}</p> :
          <ol className="mt-3 divide-y divide-[var(--ui-border)] overflow-hidden rounded-lg border border-[var(--ui-border)] bg-white">
            {events.map((event) => {
              const details = JSON.parse(event.detailsJson) as { previousStatus?: string; nextStatus?: string; reason?: string; months?: number };
              const time = decisionTime(locale, event.createdAt);
              const tone = event.action === "organization.active" ? "bg-[var(--ui-primary-subtle)] text-[var(--ui-primary-hover)]"
                : event.action === "organization.banned" ? "bg-red-50 text-red-700"
                  : event.action === "organization.suspended" ? "bg-[var(--ui-accent-subtle)] text-[var(--ui-warning)]"
                    : "bg-[var(--ui-page)] text-[var(--ui-text-secondary)]";
              return <li key={event.id} className="min-w-0 px-4 py-3 text-sm">
                <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <span className={`self-start rounded px-2 py-1 text-xs font-semibold ${tone}`}>{decisionLabel(locale, event, details.previousStatus)}</span>
                  <time dateTime={time.iso} dir="ltr" className="text-xs text-[var(--ui-text-secondary)]">{time.label} UTC</time>
                </div>
                {event.organizationId ? <Link href={`/admin/brokers/${event.organizationId}`} className="mt-2 block break-words font-semibold text-[var(--ui-text)] hover:text-[var(--ui-primary)] hover:underline">{event.organizationName ?? t(locale, "Unknown broker")}</Link> :
                  <p className="mt-2 font-semibold">{event.organizationName ?? t(locale, "Unknown broker")}</p>}
                {event.action === "subscription.extended" && details.months && <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                  {t(locale, "Extended by")} {details.months} {t(locale, details.months === 1 ? "month" : "months")}
                </p>}
                {details.reason && <p className="mt-1 break-words text-xs text-[var(--ui-text-secondary)]">{t(locale, "Reason")}: {details.reason}</p>}
                <p className="mt-1 break-all text-xs text-[var(--ui-text-secondary)]">{t(locale, "By")} <bdi dir="ltr">{event.actorEmail ?? t(locale, "System")}</bdi></p>
              </li>;
            })}
          </ol>}
      </section>
      </div>
    </main>
  </div>;
}
