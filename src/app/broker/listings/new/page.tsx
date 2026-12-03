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

export default async function NewListingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active") redirect("/broker");
  const profile = getBrokerProfile(session.user.id);
  const locale = await getLocale();
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href="/broker/listings" className="workspace-kicker hover:underline">{t(locale, "Listings")}</Link>
        <h1 className="workspace-title">{t(locale, "New listing")}</h1>
      </div></div>
      <ListingForm contactDefaults={profile ?? { contactName: session.user.name, contactPhone: "", contactWhatsapp: "", contactEmail: "" }} />
    </main>
  </div>;
}
