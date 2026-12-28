import { autocompletePlaces, getPlaceLocation, GooglePlacesError } from "@/lib/google-places";
import { auth } from "@/lib/auth";
import { resolveMapLink } from "@/lib/resolve-map-link";

const requests = new Map<string, { count: number; resetAt: number }>();
const sessionPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const placeIdPattern = /^[A-Za-z0-9_-]{1,256}$/;
const noStore = { "Cache-Control": "private, no-store" };

function limited(request: Request) {
  const identity = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const current = requests.get(identity);
  if (!current || current.resetAt <= now) {
    if (requests.size > 1000) {
      for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
    }
    requests.set(identity, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  current.count++;
  return current.count > 60;
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  if (limited(request)) return Response.json({ error: "Too many searches. Try again shortly." }, { status: 429, headers: noStore });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid request");
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid search request." }, { status: 400, headers: noStore });
  }

  if (body.action === "map-link" && typeof body.input === "string") {
    try {
      const location = await resolveMapLink(body.input, request.signal);
      return Response.json({ location }, { status: location ? 200 : 422, headers: noStore });
    } catch {
      return Response.json({ location: null }, { status: 502, headers: noStore });
    }
  }
  if (typeof body.sessionToken !== "string" || !sessionPattern.test(body.sessionToken)) {
    return Response.json({ error: "Invalid search session." }, { status: 400, headers: noStore });
  }
  try {
    if (body.action === "autocomplete") {
      const center = body.center as { latitude?: unknown; longitude?: unknown } | null;
      if (typeof body.input !== "string" || body.input.trim().length < 3 || body.input.length > 100 ||
        !center || typeof center.latitude !== "number" || typeof center.longitude !== "number" ||
        !Number.isFinite(center.latitude) || !Number.isFinite(center.longitude) ||
        Math.abs(center.latitude) > 90 || Math.abs(center.longitude) > 180 ||
        (body.language !== "ar" && body.language !== "en")) {
        return Response.json({ error: "Invalid place search." }, { status: 400, headers: noStore });
      }
      const suggestions = await autocompletePlaces(body.input.trim(), body.sessionToken, {
        latitude: center.latitude, longitude: center.longitude,
      }, body.language);
      return Response.json({ suggestions }, { headers: noStore });
    }
    if (body.action === "details") {
      if (typeof body.placeId !== "string" || !placeIdPattern.test(body.placeId)) {
        return Response.json({ error: "Invalid place." }, { status: 400, headers: noStore });
      }
      const location = await getPlaceLocation(body.placeId, body.sessionToken);
      return Response.json({ location }, { headers: noStore });
    }
    return Response.json({ error: "Invalid search action." }, { status: 400, headers: noStore });
  } catch (error) {
    if (error instanceof GooglePlacesError) {
      return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    }
    return Response.json({ error: "Google place search is unavailable." }, { status: 502, headers: noStore });
  }
}
