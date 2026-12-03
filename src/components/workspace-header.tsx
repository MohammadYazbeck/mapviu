import Image from "next/image";
import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { MobileAppNav } from "@/components/mobile-app-nav";
import { DesktopNavigation } from "@/components/desktop-navigation";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export async function WorkspaceHeader({ role, brokerAccess }: {
  role: "broker" | "admin";
  brokerAccess?: "active" | "expired" | "other";
}) {
  const locale = await getLocale();
  const home = role === "broker" ? "/broker" : "/admin";
  return <>
    <header className="sticky top-0 z-40 border-b border-[var(--ui-border)] bg-white px-4 lg:px-8">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 lg:h-[68px]">
        <Link href={home} aria-label={t(locale, role === "broker" ? "Broker workspace" : "Admin workspace")}
          className="shrink-0 rounded-sm focus-visible:outline-offset-4">
          <Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-8 w-auto lg:h-9" priority />
        </Link>
        <DesktopNavigation role={role} brokerAccess={brokerAccess} />
        <div className="flex shrink-0 items-center gap-1.5">
          <LocaleSwitcher /><SignOutButton />
        </div>
      </div>
    </header>
    <MobileAppNav role={role} brokerAccess={brokerAccess} />
  </>;
}
