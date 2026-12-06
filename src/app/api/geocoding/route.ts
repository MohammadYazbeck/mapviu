import { reverseGeocodeLocality } from "@/lib/google-geocoding";
import { GooglePlacesError } from "@/lib/google-places";
import { auth } from "@/lib/auth";

const requests = new Map<string, { count: number; resetAt: number }>();
const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  const identity = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const entry = requests.get(identity);
  if (requests.size > 1000) for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
  if (entry && entry.resetAt > now) {
    entry.count++;
    if (entry.count > 60) return Response.json({ error: "Too many searches. Try again shortly." }, { status: 429, headers: noStore });
  } else requests.set(identity, { count: 1, resetAt: now + 60_000 });

  let body: { latitude?: unknown; longitude?: unknown; language?: unknown };
  try { body = await request.json(); } catch { body = {}; }
  const { latitude, longitude, language } = body ?? {};
  // This endpoint only serves the Syrian parcel map, not arbitrary global lookups.
  if (typeof latitude !== "number" || typeof longitude !== "number" ||
    !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    latitude < 32 || latitude > 38 || longitude < 35 || longitude > 43 ||
    (language !== "ar" && language !== "en")) {
    return Response.json({ error: "Invalid location." }, { status: 400, headers: noStore });
  }
  try {
    const locality = await reverseGeocodeLocality(latitude, longitude, language);
    return Response.json({ locality }, { headers: noStore });
  } catch (error) {
    const status = error instanceof GooglePlacesError ? error.status : 502;
    return Response.json({ error: "Google location lookup is unavailable." }, { status, headers: noStore });
  }
}
