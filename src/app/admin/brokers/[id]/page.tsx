import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AdminActionError, getBrokerForAdmin, listBrokerListingsForAdmin } from "@/lib/admin-service";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { AdminHeader } from "@/components/admin-header";
import { ListingSummaryRow } from "@/components/listing-summary-row";
import { AdminBrokerProfileForm } from "@/components/admin-broker-profile-form";
import { BrokerProfilePhoto } from "@/components/broker-profile-photo";
import { getAdminBrokerPhotoId } from "@/lib/broker-profile-photo";
import { AdminPendingActions } from "@/components/admin-pending-actions";
import { LoginControls } from "./login-controls";

export default async function BrokerListingsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const { id } = await params;
  const locale = await getLocale();
  let data: ReturnType<typeof listBrokerListingsForAdmin>;
  let broker: ReturnType<typeof getBrokerForAdmin>;
  let photoId: string | null;
  try {
    data = listBrokerListingsForAdmin(session.user.id, id);
    broker = getBrokerForAdmin(session.user.id, id);
    photoId = getAdminBrokerPhotoId(session.user.id, id);
  } catch (error) {
    if (error instanceof AdminActionError) notFound();
    throw error;
  }
  const canEdit = broker.status === "active" || broker.status === "suspended";
  const editing = canEdit && (await searchParams).edit === "1";
  return <div className="workspace-shell">
    <AdminHeader />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href="/admin/brokers" className="workspace-kicker hover:underline">{t(locale, "Brokers")}</Link>
        <h1 className="workspace-title">{broker.organizationName}</h1>
        <p className="workspace-subtitle">{t(locale, broker.status[0].toUpperCase() + broker.status.slice(1))} | <bdi dir="ltr">{broker.loginPhone || broker.ownerEmail}</bdi></p>
      </div></div>
      {broker.status === "pending" && <section className="workspace-section" aria-labelledby="pending-broker-heading">
        <h2 id="pending-broker-heading" className="workspace-section-title">{t(locale, "Pending approvals")}</h2>
        <div className="mt-3"><AdminPendingActions organizationId={id} organizationName={broker.organizationName} /></div>
      </section>}
      <section className="workspace-section" aria-labelledby="broker-profile-heading">
        <div className="workspace-section-head">
          <h2 id="broker-profile-heading" className="workspace-section-title">{t(locale, "Broker profile")}</h2>
          {canEdit && <Link href={editing ? `/admin/brokers/${id}` : `/admin/brokers/${id}?edit=1`}
            className="inline-flex min-h-10 items-center rounded-md border border-[var(--ui-border)] px-3 text-sm font-medium text-[var(--ui-primary)] hover:border-[var(--ui-primary)]">
            {t(locale, editing ? "Cancel" : "Edit profile")}
          </Link>}
        </div>
        <BrokerProfilePhoto initialPhotoId={photoId} readOnly={!editing} endpoint={`/api/admin/organizations/${id}/photo`} />
        {editing ? <AdminBrokerProfileForm broker={broker} /> : <dl className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {[
            ["Broker or office name", broker.organizationName], ["Account name", broker.ownerName],
            ["Sign-in email", broker.ownerEmail.endsWith("@phone.invalid") ? "" : broker.ownerEmail], ["Contact name", broker.contactName],
            ["Contact phone", broker.contactPhone], ["WhatsApp (optional)", broker.contactWhatsapp],
            ["Email (optional)", broker.contactEmail],
          ].map(([label, value]) => <div key={label} className="min-w-0 border-b border-[var(--ui-border)] pb-3">
            <dt className="text-xs text-[var(--ui-text-secondary)]">{t(locale, label)}</dt>
            <dd className="mt-1 break-words text-sm font-medium" dir={label.includes("email") || label === "Email (optional)" ? "ltr" : undefined}>{value || "-"}</dd>
          </div>)}
        </dl>}
      </section>
      {(broker.status === "active" || broker.status === "pending") && <LoginControls id={id} phone={broker.loginPhone} />}
      <section className="workspace-section" aria-labelledby="broker-listings-heading">
        <h2 id="broker-listings-heading" className="workspace-section-title">{t(locale, "Listings")} ({data.listings.length})</h2>
        <p className="mt-1 text-sm text-[var(--ui-text-secondary)]">{t(locale, "Read-only inspection")}</p>
        {data.listings.length === 0 ? <p className="workspace-empty mt-5">{t(locale, "No listings.")}</p> :
          <ul className="mt-5 border-y border-[var(--ui-border)] bg-white">
            {data.listings.map((listing) => <ListingSummaryRow key={listing.id} listing={listing}
              href={`/admin/brokers/${id}/listings/${listing.id}`} locale={locale}
              imageSrc={listing.coverImageId ? `/api/admin/brokers/${id}/listings/${listing.id}/images/${listing.coverImageId}` : null} />)}
          </ul>}
      </section>
    </main>
  </div>;
}
