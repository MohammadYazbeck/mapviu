import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getPlatformMetrics, isSuperAdmin, listOrganizations, listRecentAdminEvents } from "@/lib/admin-service";
import { AdminOrganizations } from "@/components/admin-organizations";
import { AdminHeader } from "@/components/admin-header";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { WorkspaceMetrics } from "@/components/workspace-metrics";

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
      <div className="workspace-heading"><div>
        <p className="workspace-kicker">{t(locale, "Platform administration")}</p>
        <h1 className="workspace-title">{t(locale, "Admin workspace")}</h1>
        <p className="workspace-subtitle">{session.user.email}</p>
      </div></div>
      <WorkspaceMetrics locale={locale} items={[
        { label: t(locale, "Pending"), value: counts.pending, accent: "orange" },
        { label: t(locale, "Active"), value: counts.active, accent: "green" },
        { label: t(locale, "Suspended"), value: counts.suspended },
        { label: t(locale, "Platform listings"), value: Object.values(metrics.listings).reduce((sum, count) => sum + count, 0) },
      ]} />

      <section className="workspace-section" aria-labelledby="organizations-heading">
        <h2 id="organizations-heading" className="workspace-section-title scroll-mt-20">{t(locale, "Broker organizations")}</h2>
        <AdminOrganizations organizations={organizations} />
      </section>

      <div className="workspace-dashboard-grid">
      <section className="workspace-section" aria-labelledby="listing-metrics-heading">
        <h2 id="listing-metrics-heading" className="workspace-section-title">{t(locale, "Platform listings")}</h2>
        <div className="mt-3 grid grid-cols-2 border-y border-[var(--ui-border)] bg-white sm:grid-cols-4">
          {(["available", "sold", "rented", "archived"] as const).map((status) => <div key={status} className="border-e border-b border-[var(--ui-border)] px-4 py-4 last:border-e-0 sm:border-b-0">
            <p className="text-xl font-semibold tabular-nums">{metrics.listings[status]}</p>
            <p className="text-xs text-[var(--ui-text-secondary)]">{t(locale, status[0].toUpperCase() + status.slice(1))}</p>
          </div>)}
        </div>
      </section>

      <section className="workspace-section" aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="workspace-section-title scroll-mt-20">{t(locale, "Recent decisions")}</h2>
        {events.length === 0 ? <p className="mt-4 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "لا توجد قرارات مسجلة بعد." : "No decisions recorded yet."}</p> :
          <ol className="mt-3 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)] bg-white">
            {events.map((event) => {
              const details = JSON.parse(event.detailsJson) as { previousStatus?: string; nextStatus?: string; reason?: string };
              return <li key={event.id} className="px-4 py-3 text-sm">
                <p className="font-medium">{event.organizationName ?? "Unknown organization"}: {details.previousStatus ?? "unknown"} to {details.nextStatus ?? event.action}</p>
                {details.reason && <p className="mt-1 text-[var(--ui-text-secondary)]">{details.reason}</p>}
                <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{event.actorEmail ?? "System"} | {event.createdAt} UTC</p>
              </li>;
            })}
          </ol>}
      </section>
      </div>
    </main>
  </div>;
}
