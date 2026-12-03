import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { nearbyParcels } from "@/lib/parcel-catalog";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") return Response.json({ error: "Broker access required." }, { status: 403 });
  const url = new URL(request.url);
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < 32 || latitude > 38 || longitude < 35 || longitude > 43 ||
    !url.searchParams.has("lat") || !url.searchParams.has("lng")) {
    return Response.json({ error: "Invalid pin location." }, { status: 400 });
  }
  return Response.json({ parcels: nearbyParcels(latitude, longitude) }, { headers: { "Cache-Control": "private, no-store" } });
}
