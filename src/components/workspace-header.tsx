import Image from "next/image";
import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { MobileAppNav } from "@/components/mobile-app-nav";
import { DesktopNavigation } from "@/components/desktop-navigation";
import { getLocale } from "@/lib/locale-server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getBrokerPhotoId } from "@/lib/broker-profile-photo";
import { t } from "@/lib/locale";
import { Map as MapIcon } from "lucide-react";
import { BrokerInstallOffer } from "@/components/install-app-provider";
import { pendingReports } from "@/lib/report-service";

export async function WorkspaceHeader({ role, brokerAccess }: {
  role: "broker" | "admin";
  brokerAccess?: "active" | "expired" | "other";
}) {
  const locale = await getLocale();
  const session = role === "admin" || brokerAccess === "active" || brokerAccess === "expired"
    ? await auth.api.getSession({ headers: await headers() }) : null;
  const brokerPhotoId = session && role === "broker" ? getBrokerPhotoId(session.user.id) : null;
  const pending = session && role === "admin" ? pendingReports(session.user.id) : 0;
  const home = role === "broker" ? "/broker" : "/admin";
  return <>
    <header className="sticky top-0 z-40 border-b border-[var(--ui-border)] bg-white px-4 lg:px-8">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 lg:h-[68px]">
        <Link href={home} aria-label={t(locale, role === "broker" ? "Broker workspace" : "Admin workspace")}
          className="shrink-0 rounded-sm focus-visible:outline-offset-4">
          <Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-8 w-auto lg:h-9" priority />
        </Link>
        <DesktopNavigation role={role} brokerAccess={brokerAccess} pending={pending} />
        <div className={`shrink-0 items-center gap-1.5 ${role === "broker" && brokerAccess !== "other" ? "hidden lg:flex" : "flex"}`}>
          <LocaleSwitcher /><SignOutButton />
        </div>
        {role === "broker" && <Link href="/" aria-label={t(locale, "Map")} title={t(locale, "Map")}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--ui-border)] text-[var(--ui-primary)] hover:border-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)] lg:hidden">
          <MapIcon size={20} strokeWidth={1.9} aria-hidden="true" />
        </Link>}
      </div>
    </header>
    <MobileAppNav role={role} brokerAccess={brokerAccess} brokerPhotoId={brokerPhotoId} pending={pending} />
    {role === "broker" && (brokerAccess === "active" || brokerAccess === "expired") && <BrokerInstallOffer />}
  </>;
}
