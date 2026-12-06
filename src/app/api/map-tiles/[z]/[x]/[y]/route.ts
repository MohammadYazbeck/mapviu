import { getSatelliteTile, GoogleMapTilesError } from "@/lib/google-map-tiles";
import { auth } from "@/lib/auth";

const requests = new Map<string, { count: number; resetAt: number }>();

export async function GET(request: Request, context: { params: Promise<{ z: string; x: string; y: string }> }) {
  const user = await auth.api.getSession({ headers: request.headers });
  if (!user) return new Response(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const identity = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const current = requests.get(identity);
  if (requests.size > 1000) {
    for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
  }
  if (current && current.resetAt > now) {
    if (++current.count > 600) return new Response(null, { status: 429 });
  } else {
    requests.set(identity, { count: 1, resetAt: now + 60_000 });
  }
  const { z, x, y } = await context.params;
  if (![z, x, y].every((value) => /^(0|[1-9][0-9]*)$/.test(value))) return new Response(null, { status: 400 });
  const session = new URL(request.url).searchParams.get("session");
  if (!session) return new Response(null, { status: 400 });
  try {
    return await getSatelliteTile(Number(z), Number(x), Number(y), session);
  } catch (error) {
    const status = error instanceof GoogleMapTilesError ? error.status : 502;
    return new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
