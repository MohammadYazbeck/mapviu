import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { getMapOverlayTransform } from "@/lib/map-overlay";
import { mapListingsForUser } from "@/lib/listing-service";
import { getBrokerAccess } from "@/lib/broker-access";
import { parcelCatalogVersion } from "@/lib/parcel-catalog";
import { ParcelMapPage } from "@/components/parcel-map-page";
import { LandingPage } from "@/components/landing-page";
import { getLocale } from "@/lib/locale-server";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <LandingPage locale={await getLocale()} />;
  const isAdmin = isSuperAdmin(session.user.id);
  return <ParcelMapPage workspaceHref={isAdmin ? "/admin" : "/broker"}
    userId={session.user.id}
    catalogVersion={parcelCatalogVersion()}
    canCreate={!isAdmin && getBrokerAccess(session.user.id).state === "active"}
    listings={isAdmin ? [] : mapListingsForUser(session.user.id)}
    canManageOverlay={isAdmin} overlayTransform={getMapOverlayTransform()} />;
}
