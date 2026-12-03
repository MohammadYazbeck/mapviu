import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AdminActionError, listBrokerListingsForAdmin } from "@/lib/admin-service";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { AdminHeader } from "@/components/admin-header";
import { ListingSummaryRow } from "@/components/listing-summary-row";

export default async function BrokerListingsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const { id } = await params;
  const locale = await getLocale();
  let data: ReturnType<typeof listBrokerListingsForAdmin>;
  try {
    data = listBrokerListingsForAdmin(session.user.id, id);
  } catch (error) {
    if (error instanceof AdminActionError) notFound();
    throw error;
  }
  return <div className="workspace-shell">
    <AdminHeader />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href="/admin" className="workspace-kicker hover:underline">{t(locale, "Admin workspace")}</Link>
        <h1 className="workspace-title">{data.organization.name} | {t(locale, "Listings")}</h1>
        <p className="workspace-subtitle">{t(locale, "Read-only inspection")}</p>
      </div></div>
      {data.listings.length === 0 ? <p className="workspace-empty mt-5">{t(locale, "No listings.")}</p> :
        <ul className="mt-5 border-y border-[var(--ui-border)] bg-white">
          {data.listings.map((listing) => <ListingSummaryRow key={listing.id} listing={listing}
            href={`/admin/brokers/${id}/listings/${listing.id}`} locale={locale}
            imageSrc={listing.coverImageId ? `/api/admin/brokers/${id}/listings/${listing.id}/images/${listing.coverImageId}` : null} />)}
        </ul>}
    </main>
  </div>;
}
