"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Building2, ClipboardList, House, LayoutDashboard, Map as MapIcon, MessageSquareWarning, Plus, UserRound, UsersRound } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

export function MobileAppNav({ role, brokerAccess, brokerPhotoId, pending }: {
  pending: number;
  role: "broker" | "admin"; brokerAccess?: "active" | "expired" | "other"; brokerPhotoId?: string | null;
}) {
  const pathname = usePathname();
  const { t } = useLocale();
  const items = role === "broker" ? [
    { href: "/broker", label: "Home", active: pathname === "/broker", icon: House },
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/listings", label: "Listings", icon: Building2,
        active: pathname.startsWith("/broker/listings") && pathname !== "/broker/listings/new" },
    ] : []),
    ...(brokerAccess === "active" ? [
      { href: "/broker/listings/new", label: "Add", active: pathname === "/broker/listings/new", icon: Plus },
    ] : []),
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/orders", label: "Orders", active: pathname.startsWith("/broker/orders"), icon: ClipboardList },
    ] : []),
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/profile", label: "Account", active: pathname === "/broker/profile", icon: UserRound },
    ] : []),
  ] : [
    { href: "/admin", label: "Overview", active: pathname === "/admin", icon: LayoutDashboard },
    { href: "/admin/brokers", label: "Brokers", active: pathname.startsWith("/admin/brokers"), icon: UsersRound },
    { href: "/admin/reports", label: "Reports", active: pathname === "/admin/reports", icon: MessageSquareWarning },
    { href: "/", label: "Map", active: pathname === "/", icon: MapIcon },
  ];

  if (role === "broker" && brokerAccess === "other") return null;

  return <nav aria-label={t("Mobile navigation")}
    className="mobile-app-nav fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ui-border)] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
    <div className="mx-auto grid max-w-lg items-stretch px-1"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const isAdd = item.href === "/broker/listings/new";
        const Icon = item.icon;
        return <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}
          className={`flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center font-medium leading-tight transition-colors active:bg-[var(--ui-primary-subtle)] ${role === "broker" ? "text-[10px]" : "text-[11px]"} ${item.active ? "text-[var(--ui-primary-hover)]" : "text-[var(--ui-text-secondary)] hover:text-[var(--ui-primary)]"}`}>
          {!isAdd && <span className={`flex h-8 w-12 items-center justify-center rounded-md ${item.active ? "bg-[var(--ui-primary-subtle)]" : ""}`}>
            {item.href === "/broker/profile" ?
              brokerPhotoId ?
                <Image src={`/api/broker/profile/photo?v=${brokerPhotoId}`} alt="" width={32} height={32} unoptimized
                  className="size-8 rounded-full border border-[var(--ui-border)] object-cover" /> :
                <span className="flex size-8 items-center justify-center rounded-full border border-[var(--ui-border)] bg-[var(--ui-primary-subtle)] text-[var(--ui-primary)]">
                  <UserRound size={18} strokeWidth={1.6} aria-hidden="true" />
                </span> :
              <Icon size={20} strokeWidth={item.active ? 2.2 : 1.8} aria-hidden="true" />}
          </span>}
          {isAdd && <span className="flex size-8 items-center justify-center rounded-full bg-[var(--ui-primary)] text-white"><Plus size={19} aria-hidden="true" /></span>}
          <span className="break-words">{t(item.label)}
            {item.href === "/admin/reports" && pending > 0 && <span className="ms-1 rounded-full bg-[var(--ui-accent-subtle)] px-1.5 font-semibold text-[var(--ui-warning)]">{pending}</span>}
          </span>
        </Link>;
      })}
    </div>
  </nav>;
}
