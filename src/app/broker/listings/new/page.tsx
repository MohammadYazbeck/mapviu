import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { BrokerHeader } from "@/components/broker-header";
import { ListingForm } from "@/components/listing-form";
import { getBrokerProfile } from "@/lib/broker-profile";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { listingSite } from "@/lib/parcel-catalog";

export default async function NewListingPage({ searchParams }: {
  searchParams: Promise<{ parcel?: string; locality?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active") redirect("/broker");
  const profile = getBrokerProfile(session.user.id);
  const locale = await getLocale();
  const { parcel, locality } = await searchParams;
  const site = typeof parcel === "string" ? listingSite(parcel) : null;
  const areaName = typeof locality === "string" ? locality.trim().slice(0, 100) : "";
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href={parcel ? "/" : "/broker/listings"} className="workspace-kicker hover:underline">{t(locale, parcel ? "Back to map" : "Listings")}</Link>
        <h1 className="workspace-title">{t(locale, "New listing")}</h1>
      </div></div>
      {parcel && !site ? <p role="alert">{t(locale, "Property data changed. Select the property again on the map.")}</p> :
        <ListingForm key={site?.key} site={site ? { ...site, locality: areaName } : undefined}
          contactDefaults={profile ?? { contactName: session.user.name, contactPhone: "", contactWhatsapp: "", contactEmail: "" }} />}
    </main>
  </div>;
}
