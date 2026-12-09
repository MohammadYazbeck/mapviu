import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { getMapOverlayTransform } from "@/lib/map-overlay";
import { ParcelMapPage } from "@/components/parcel-map-page";
import { LandingPage } from "@/components/landing-page";
import { getLocale } from "@/lib/locale-server";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <LandingPage locale={await getLocale()} />;
  const isAdmin = isSuperAdmin(session.user.id);
  return <ParcelMapPage workspaceHref={isAdmin ? "/admin" : "/broker"}
    canManageOverlay={isAdmin} overlayTransform={getMapOverlayTransform()} />;
}
