import Link from "next/link";
import { orderStatuses, propertyTypes } from "@/lib/order-preferences";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getOrderForUser } from "@/lib/order-service";
import { BrokerHeader } from "@/components/broker-header";
import { OrderForm } from "@/components/order-form";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const { id } = await params;
  const order = getOrderForUser(session.user.id, id);
  if (!order) notFound();
  const locale = await getLocale();
  const p = order.preferences;
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading"><div className="min-w-0">
        <Link href="/broker/orders" className="workspace-kicker hover:underline">{t(locale, "Orders")}</Link>
        <h1 className="workspace-title break-words">{order.listingName}</h1>
      </div></div>
      {access.state === "expired" ? <>
        <p className="mt-6 border-s-4 border-[var(--ui-accent)] bg-[var(--ui-accent-subtle)] px-4 py-3 text-sm text-[var(--ui-warning)]">{t(locale, "Subscription read-only orders")}</p>
        <dl className="mt-6 max-w-2xl divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
          <div className="py-4"><dt>{t(locale, "Status")}</dt><dd>{t(locale, orderStatuses[order.status])}</dd></div>
          {order.clientName && <div className="py-4"><dt>{t(locale, "Client name")}</dt><dd>{order.clientName} · <bdi dir="ltr">{order.clientPhone}</bdi></dd></div>}
          {p && <div className="py-4"><dt>{t(locale, "Property details")}</dt>
            <dd>{[p.intent === "rent" ? t(locale, "Rent") : locale === "ar" ? "شراء" : "Buy",
              p.propertyType && t(locale, propertyTypes[p.propertyType as keyof typeof propertyTypes]), p.location,
              p.intent === "rent" && `${p.rentTermMonths} ${t(locale, p.rentTermMonths === 1 ? "month" : "months")}`].filter(Boolean).join(" · ")}</dd>
            <dd><bdi>{p.minArea ?? "…"} – {p.maxArea ?? "…"} m²</bdi> · <bdi>{p.minBudget ?? "…"} – {p.maxBudget ?? "…"} {p.currency}</bdi></dd>
          </div>}
          <div className="py-4"><dt className="text-xs font-semibold text-[var(--ui-text-secondary)]">{t(locale, "Listing name")}</dt><dd className="mt-1 break-words text-sm">{order.listingName}</dd></div>
          <div className="py-4"><dt className="text-xs font-semibold text-[var(--ui-text-secondary)]">{t(locale, "Order details")}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{order.requestText}</dd></div>
          <div className="py-4"><dt className="text-xs font-semibold text-[var(--ui-text-secondary)]">{t(locale, "Owner name")}</dt><dd className="mt-1 break-words text-sm">{order.ownerName}</dd></div>
          <div className="py-4"><dt className="text-xs font-semibold text-[var(--ui-text-secondary)]">{t(locale, "Owner phone")}</dt><dd className="mt-1 text-sm" dir="ltr">{order.ownerPhone}</dd></div>
        </dl>
      </> : <OrderForm initial={order} />}
    </main>
  </div>;
}
