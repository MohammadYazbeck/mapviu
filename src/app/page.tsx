import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { getMapOverlayTransform } from "@/lib/map-overlay";
import { ParcelMapPage } from "@/components/parcel-map-page";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const isAdmin = isSuperAdmin(session.user.id);
  return <ParcelMapPage workspaceHref={isAdmin ? "/admin" : "/broker"}
    canManageOverlay={isAdmin} overlayTransform={getMapOverlayTransform()} />;
}
