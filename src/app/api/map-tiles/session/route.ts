import { sharedSatelliteSession, GoogleMapTilesError, mapFailure } from "@/lib/google-map-tiles";
import { auth } from "@/lib/auth";

const requests = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const identity = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const current = requests.get(identity);
  if (requests.size > 1000) {
    for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
  }
  if (current && current.resetAt > now) {
    if (++current.count > 10) return new Response(null, { status: mapFailure("session", new GoogleMapTilesError("Rate limit", 429)) });
  } else {
    requests.set(identity, { count: 1, resetAt: now + 60_000 });
  }
  let language: unknown;
  try {
    const body = await request.json() as { language?: unknown };
    language = body?.language;
  } catch {
    return new Response(null, { status: 400 });
  }
  if (language !== "ar" && language !== "en") return new Response(null, { status: 400 });
  try {
    const session = await sharedSatelliteSession(language);
    return Response.json({ session }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = mapFailure("session", error);
    const diagnostic = process.env.NODE_ENV !== "production" && error instanceof GoogleMapTilesError ? error.message : undefined;
    return Response.json({ error: "Google satellite is unavailable.", ...(diagnostic ? { diagnostic } : {}) },
      { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
