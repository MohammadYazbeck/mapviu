import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin, listOrganizations } from "@/lib/admin-service";
import { AdminHeader } from "@/components/admin-header";
import { AdminOrganizations } from "@/components/admin-organizations";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function AdminBrokersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (!isSuperAdmin(session.user.id)) notFound();
  const locale = await getLocale();
  const organizations = listOrganizations(session.user.id);
  const { status } = await searchParams;
  const initialFilter = status === "pending" || status === "active" || status === "suspended" || status === "banned" ? status : "all";

  return <div className="workspace-shell">
    <AdminHeader />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <p className="workspace-kicker">{t(locale, "Platform administration")}</p>
        <h1 className="workspace-title">{t(locale, "Brokers")}</h1>
        <p className="workspace-subtitle">{organizations.length} {t(locale, "Broker organizations")}</p>
      </div></div>
      <AdminOrganizations organizations={organizations} initialFilter={initialFilter} />
    </main>
  </div>;
}
