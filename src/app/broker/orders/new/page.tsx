import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getListingForUser } from "@/lib/listing-service";
import { BrokerHeader } from "@/components/broker-header";
import { OrderForm } from "@/components/order-form";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ listingId?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active") redirect("/broker/orders");
  const locale = await getLocale();
  const params = await searchParams;
  const listing = typeof params.listingId === "string" ? getListingForUser(session.user.id, params.listingId) : undefined;
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess="active" />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href="/broker/orders" className="workspace-kicker hover:underline">{t(locale, "Orders")}</Link>
        <h1 className="workspace-title">{t(locale, "New order")}</h1>
      </div></div>
      <OrderForm initialListingName={listing?.title} initialOwnerName={listing?.ownerName} initialOwnerPhone={listing?.ownerPhone} />
    </main>
  </div>;
}
