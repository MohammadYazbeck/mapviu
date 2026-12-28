import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { collectionWorkspace } from "@/lib/collection-service";
import { BrokerHeader } from "@/components/broker-header";
import { ListingTabs } from "@/components/listing-tabs";
import { CollectionManager } from "@/components/collection-manager";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const locale = await getLocale();
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <h1 className="workspace-title">{t(locale, "Listings")}</h1>
      <ListingTabs ar={locale === "ar"} collections />
      <CollectionManager {...collectionWorkspace(session.user.id)} readOnly={access.state !== "active"}
        startNew={(await searchParams).new === "1"} />
    </main>
  </div>;
}
