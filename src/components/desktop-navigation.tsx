"use client";

import { WorkspaceTab } from "./workspace-tab";
import { MapPinned } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLocale } from "@/components/locale-provider";

export function DesktopNavigation({ role, brokerAccess, pending }: {
  pending: number;
  role: "broker" | "admin";
  brokerAccess?: "active" | "expired" | "other";
}) {
  const { t } = useLocale();
  const pathname = usePathname();
  const items = role === "broker" ? [
    { href: "/broker", label: "Overview", active: pathname === "/broker" },
    ...(brokerAccess === "active" || brokerAccess === "expired" ? [
      { href: "/broker/listings", label: "Listings", active: pathname.startsWith("/broker/listings") },
      { href: "/broker/orders", label: "Orders", active: pathname.startsWith("/broker/orders") },
      { href: "/broker/profile", label: "Account", active: pathname === "/broker/profile" },
    ] : []),
    { href: "/", label: "Map", active: pathname === "/" },
  ] : [
    { href: "/admin", label: "Overview", active: pathname === "/admin" },
    { href: "/admin/brokers", label: "Brokers", active: pathname.startsWith("/admin/brokers") },
    { href: "/admin/reports", label: "Reports", active: pathname === "/admin/reports" },
    { href: "/", label: "Map", active: pathname === "/" },
  ];

  return <nav aria-label={t("Navigation")} className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex">
    {items.map((item) => <WorkspaceTab key={item.href} href={item.href} active={item.active}
      className={`desktop-nav-link relative inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors ${item.active ? "font-semibold text-[var(--ui-primary-hover)]" : "text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"}`}>
      {item.href === "/" && <MapPinned size={18} className="me-2 text-[var(--ui-primary)]" aria-hidden="true" />}
      {t(item.label)}
      {item.href === "/admin/reports" && pending > 0 && <span className="ms-2 rounded-full bg-[var(--ui-accent-subtle)] px-2 text-xs font-semibold text-[var(--ui-warning)]">{pending}</span>}
    </WorkspaceTab>)}
  </nav>;
}
