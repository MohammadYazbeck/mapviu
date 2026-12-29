"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { LocaleSwitcher } from "@/components/locale-switcher";
import type { OverlayTransform } from "@/components/map/types";
import type { MapListing } from "@/lib/listing-service";

function MapLoading() {
  const { t } = useLocale();
  return <div className="flex h-full w-full items-center justify-center bg-[var(--ui-text)] text-sm font-medium text-white/80">{t("Loading map...")}</div>;
}

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <MapLoading />,
});

export function ParcelMapPage({ workspaceHref, canManageOverlay, overlayTransform, listings, userId, canCreate, catalogVersion }: {
  canCreate: boolean;
  catalogVersion: string;
  userId: string;
  listings: MapListing[];
  workspaceHref: "/admin" | "/broker";
  canManageOverlay: boolean;
  overlayTransform: OverlayTransform;
}) {
  const { t } = useLocale();
  return (
    <div className="map-screen flex h-dvh w-full flex-none flex-col overflow-hidden bg-white">
      <header className="z-20 shrink-0 border-b border-[var(--ui-border)] bg-white px-4 py-2 md:px-6">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.png"
              width={178}
              height={55}
              alt="Mapivu"
              priority
              className="h-9 w-auto md:h-11"
            />
            <div className="hidden h-8 w-px bg-[var(--ui-primary)]/20 sm:block" />
            <div className="hidden sm:block">
              <div className="text-sm font-semibold text-[var(--ui-text)]">{t("Parcel Map")}</div>
            </div>
          </div>
          <nav className="flex items-center gap-2"><div className="hidden lg:block"><LocaleSwitcher /></div><Link href={workspaceHref} className="inline-flex min-h-10 items-center rounded-md bg-[var(--ui-primary)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--ui-primary-hover)] sm:text-sm">
            {t("Workspace")}
          </Link></nav>
        </div>
      </header>
      <main className="relative isolate min-h-0 flex-1">
        <MapView key={userId} userId={userId} listings={listings} canCreate={canCreate} catalogVersion={catalogVersion}
          canManageOverlay={canManageOverlay} initialOverlayTransform={overlayTransform} />
      </main>
    </div>
  );
}
