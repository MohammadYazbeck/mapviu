import { getSatelliteAttribution, mapFailure } from "@/lib/google-map-tiles";
import { auth } from "@/lib/auth";

const requests = new Map<string, { count: number; resetAt: number }>();

export async function GET(request: Request) {
  const user = await auth.api.getSession({ headers: request.headers });
  if (!user) return new Response(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const identity = user.user.id;
  const now = Date.now();
  const current = requests.get(identity);
  if (requests.size > 1000) {
    for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
  }
  if (current && current.resetAt > now) {
    if (++current.count > 60) {
      if (current.count === 61) console.warn("[map-tiles] viewport 429 AccountLimit");
      return new Response(null, { status: 429, headers: {
        "Retry-After": String(Math.ceil((current.resetAt - now) / 1000)),
        "Cache-Control": "private, no-store",
      } });
    }
  } else {
    requests.set(identity, { count: 1, resetAt: now + 60_000 });
  }
  const query = new URL(request.url).searchParams;
  const session = query.get("session");
  const fields = ["north", "south", "east", "west", "zoom"] as const;
  if (!session || fields.some((field) => query.get(field) === null || query.get(field) === "")) {
    return new Response(null, { status: 400 });
  }
  const bounds = Object.fromEntries(fields.map((field) => [field, Number(query.get(field))])) as {
    north: number; south: number; east: number; west: number; zoom: number;
  };
  try {
    const copyright = await getSatelliteAttribution(bounds, session);
    return Response.json({ copyright }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = mapFailure("viewport", error);
    return new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
