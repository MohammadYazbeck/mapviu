"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

export function MobileAppNav({ role, brokerAccess }: { role: "broker" | "admin"; brokerAccess?: "active" | "expired" | "other" }) {
  const pathname = usePathname();
  const { t } = useLocale();
  const items = role === "broker" ? [
    { href: "/broker", label: "Home", active: pathname === "/broker" },
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/listings", label: "Listings",
        active: pathname.startsWith("/broker/listings") && pathname !== "/broker/listings/new" },
    ] : []),
    ...(brokerAccess === "active" ? [
      { href: "/broker/listings/new", label: "Add", active: pathname === "/broker/listings/new" },
    ] : []),
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/orders", label: "Orders", active: pathname.startsWith("/broker/orders") },
    ] : []),
    { href: "/", label: "Map", active: false },
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/profile", label: "Account", active: pathname === "/broker/profile" },
    ] : []),
  ] : [
    { href: "/admin", label: "Home", active: pathname === "/admin" },
    { href: "/admin#organizations-heading", label: "Brokers", active: pathname.startsWith("/admin/brokers") },
    { href: "/admin#activity-heading", label: "Activity", active: false },
    { href: "/", label: "Map", active: false },
  ];

  return <nav aria-label={t("Mobile navigation")}
    className="mobile-app-nav fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ui-border)] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
    <div className="mx-auto grid max-w-lg items-stretch px-1"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const isAdd = item.href === "/broker/listings/new";
        return <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}
          className={`flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center text-[11px] font-medium leading-tight transition-colors active:bg-[var(--ui-primary-subtle)] ${item.active ? "text-[var(--ui-primary-hover)]" : "text-[var(--ui-text-secondary)] hover:text-[var(--ui-primary)]"}`}>
          {isAdd && <span className="flex size-8 items-center justify-center rounded-full bg-[var(--ui-primary)] text-white"><Plus size={19} aria-hidden="true" /></span>}
          <span className={`break-words ${item.active && !isAdd ? "border-b-2 border-[var(--ui-primary)] pb-1" : ""}`}>{t(item.label)}</span>
        </Link>;
      })}
    </div>
  </nav>;
}
