import Link from "next/link";
import { orderStatuses, propertyTypes } from "@/lib/order-preferences";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ClipboardList, Plus, Search } from "lucide-react";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { listOrdersForUser } from "@/lib/order-service";
import { BrokerHeader } from "@/components/broker-header";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const locale = await getLocale();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const result = listOrdersForUser(session.user.id, query, Number(params.page ?? "1"));
  const pageHref = (page: number) => `/broker/orders?${new URLSearchParams({ q: query, page: String(page) })}`;
  const date = (value: string) => new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`)
    .toLocaleDateString(locale === "ar" ? "ar-SY" : "en-US");

  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading">
        <div>
          <Link href="/broker" className="workspace-kicker hover:underline">{t(locale, "Broker workspace")}</Link>
          <h1 className="workspace-title">{t(locale, "Orders")}</h1>
          <p className="workspace-subtitle">{result.count.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")}</p>
        </div>
        {access.state === "active" && <Link href="/broker/orders/new" className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[var(--ui-primary)] px-3 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)]">
          <Plus size={16} aria-hidden="true" />{t(locale, "New order")}</Link>}
      </div>
      {access.state === "expired" && <p className="mt-5 border-s-4 border-[var(--ui-accent)] bg-[var(--ui-accent-subtle)] px-4 py-3 text-sm text-[var(--ui-warning)]">{t(locale, "Subscription read-only orders")}</p>}
      <form action="/broker/orders" method="GET" className="mt-6 flex max-w-xl gap-2 border-y border-[var(--ui-border)] py-4">
        <input type="search" name="q" defaultValue={query} maxLength={100} aria-label={t(locale, "Search orders")}
          placeholder={t(locale, "Search orders")} className="min-h-10 min-w-0 flex-1 rounded-md border border-[var(--ui-border)] bg-white px-3 text-sm outline-none focus:border-[var(--ui-primary)]" />
        <button type="submit" aria-label={t(locale, "Search")} title={t(locale, "Search")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--ui-text)] text-white hover:bg-[var(--ui-text)]">
          <Search size={18} aria-hidden="true" />
        </button>
      </form>
      {result.items.length === 0 ? <div className="workspace-empty mt-4">
        <ClipboardList size={28} className="mx-auto mb-3 text-[var(--ui-primary)]" aria-hidden="true" />{t(locale, "No orders found.")}
      </div> : <ul className="mt-4 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)] bg-white">
        {result.items.map((order) => <li key={order.id} className="flex min-w-0 items-center gap-3 px-3 py-4 hover:bg-[var(--ui-primary-subtle)] sm:gap-5 sm:px-4">
          <Link href={`/broker/orders/${order.id}`} className="min-w-0 flex-1 py-1">
            <span className="block truncate text-sm font-semibold text-[var(--ui-text)]">{order.listingName}</span>
            <span className="mt-1 block truncate text-xs text-primary">{[
              t(locale, orderStatuses[order.status]),
              order.preferences && (order.preferences.intent === "rent" ? t(locale, "Rent") : locale === "ar" ? "شراء" : "Buy"),
              order.preferences?.propertyType && t(locale, propertyTypes[order.preferences.propertyType as keyof typeof propertyTypes]),
              order.preferences?.location,
            ].filter(Boolean).join(" · ")}</span>
            {order.requestText && <span className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-[var(--ui-text-secondary)]">{order.requestText}</span>}
            <span className="mt-2 block text-xs text-[var(--ui-text-secondary)]">{order.clientName || order.ownerName} · <time dateTime={order.updatedAt}>{date(order.updatedAt)}</time></span>
          </Link>
          <a href={`tel:${(order.clientPhone || order.ownerPhone).replace(/[^+\d]/g, "")}`} aria-label={`${t(locale, order.clientPhone ? "Client phone" : "Owner phone")}: ${order.clientPhone || order.ownerPhone}`}
            className="max-w-28 shrink-0 truncate text-xs font-semibold text-[var(--ui-primary)] hover:underline sm:max-w-none sm:text-sm" dir="ltr">{order.clientPhone || order.ownerPhone}</a>
        </li>)}
      </ul>}
      {result.pageCount > 1 && <nav className="mt-6 flex items-center justify-between gap-4 text-sm" aria-label={t(locale, "Orders")}>
        {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="font-medium text-[var(--ui-primary)]">{t(locale, "Previous")}</Link> : <span />}
        <span>{t(locale, "Page")} {result.page} {t(locale, "of")} {result.pageCount}</span>
        {result.page < result.pageCount ? <Link href={pageHref(result.page + 1)} className="font-medium text-[var(--ui-primary)]">{t(locale, "Next")}</Link> : <span />}
      </nav>}
    </main>
  </div>;
}
