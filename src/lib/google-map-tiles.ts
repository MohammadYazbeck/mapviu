import { createHmac, timingSafeEqual } from "node:crypto";

export class GoogleMapTilesError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

function providerStatus(status: number) {
  return status === 401 || status === 403 ? 403 : status === 429 ? 429 : 502;
}

export function mapFailure(stage: "session" | "viewport" | "tile", cause: unknown) {
  const status = cause instanceof GoogleMapTilesError ? cause.status : 502;
  // Never log upstream URLs, which contain credentials and viewport coordinates.
  console.warn("[map-tiles]", stage, status, cause instanceof Error ? cause.name : "unknown");
  return status;
}

function configuration() {
  const key = process.env.GOOGLE_MAP_TILES_API_KEY?.trim();
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!key || !secret || secret.length < 32) {
    throw new GoogleMapTilesError("Google satellite is not configured.", 503);
  }
  return { key, secret };
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function readSession(signedSession: string, secret: string, now: number) {
  const [payload, providedSignature, extra] = signedSession.split(".");
  if (!payload || !providedSignature || extra || signedSession.length > 1024) {
    throw new GoogleMapTilesError("Invalid map session.", 400);
  }
  const expected = Buffer.from(signature(payload, secret));
  const provided = Buffer.from(providedSignature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    throw new GoogleMapTilesError("Invalid map session.", 400);
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    throw new GoogleMapTilesError("Invalid map session.", 400);
  }
  if (!decoded || typeof decoded !== "object" || !("token" in decoded) || !("expiresAt" in decoded) ||
    typeof decoded.token !== "string" || !/^[A-Za-z0-9_-]{1,512}$/.test(decoded.token) ||
    typeof decoded.expiresAt !== "number" || !Number.isSafeInteger(decoded.expiresAt) || decoded.expiresAt <= now) {
    throw new GoogleMapTilesError("Expired or invalid map session.", 400);
  }
  return decoded.token;
}

export async function createSatelliteSession(language: "ar" | "en", fetcher: typeof fetch = fetch, now = Date.now()) {
  const { key, secret } = configuration();
  const response = await fetcher(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mapType: "satellite", language, region: "SY", highDpi: true }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as {
      error?: { message?: unknown; status?: unknown; details?: { reason?: unknown }[]; errors?: { reason?: unknown }[] };
    } | null;
    const detail = [...(body?.error?.details ?? []), ...(body?.error?.errors ?? [])]
      .find((entry) => typeof entry.reason === "string")?.reason;
    const reason = typeof body?.error?.message === "string" ? body.error.message
      : typeof body?.error?.status === "string" ? body.error.status : "";
    const safeReason = `${reason}${typeof detail === "string" ? ` [${detail}]` : ""}`
      .replaceAll(key, "[redacted]").replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]").slice(0, 240);
    throw new GoogleMapTilesError(`Google satellite session failed (HTTP ${response.status}${safeReason ? `: ${safeReason}` : ""}).`, providerStatus(response.status));
  }
  const data = await response.json() as { session?: unknown; expiry?: unknown };
  const expiresAt = Number(data.expiry) * 1000;
  if (typeof data.session !== "string" || !/^[A-Za-z0-9_-]{1,512}$/.test(data.session) ||
    !Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + 15 * 24 * 60 * 60 * 1000) {
    throw new GoogleMapTilesError("Google satellite returned an invalid session.");
  }
  const payload = Buffer.from(JSON.stringify({ token: data.session, expiresAt })).toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}

// A Google session describes display settings, not a broker. Keep only the two
// language variants in memory, and coalesce concurrent requests for the same one.
const sessions = new Map<string, { token: Promise<string>; until: number }>();
export function sharedSatelliteSession(language: "ar" | "en", fetcher: typeof fetch = fetch, now = Date.now()) {
  const cached = sessions.get(language);
  if (cached && cached.until > now) return cached.token;
  const entry = { token: createSatelliteSession(language, fetcher, now), until: now + 600_000 };
  sessions.set(language, entry);
  entry.token.then(signed => {
    const { expiresAt } = JSON.parse(Buffer.from(signed.split(".")[0], "base64url").toString("utf8"));
    entry.until = Math.min(entry.until, expiresAt - 30_000);
  }, () => {
    if (sessions.get(language) === entry) sessions.delete(language);
  });
  return entry.token;
}

export async function getSatelliteTile(z: number, x: number, y: number, session: string, fetcher: typeof fetch = fetch, now = Date.now()) {
  const { key, secret } = configuration();
  if (!Number.isInteger(z) || z < 0 || z > 22 || !Number.isInteger(x) || !Number.isInteger(y) ||
    x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) {
    throw new GoogleMapTilesError("Invalid tile coordinates.", 400);
  }
  const token = readSession(session, secret, now);
  const url = `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(token)}&key=${encodeURIComponent(key)}`;
  const response = await fetcher(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new GoogleMapTilesError("Google satellite tile is unavailable.", providerStatus(response.status));
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim();
  if (contentType !== "image/png" && contentType !== "image/jpeg") {
    throw new GoogleMapTilesError("Google satellite returned an invalid tile.");
  }
  return new Response(response.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": response.headers.get("cache-control") ?? "private, no-store",
    },
  });
}

export async function getSatelliteAttribution(
  bounds: { north: number; south: number; east: number; west: number; zoom: number },
  session: string,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
) {
  const { key, secret } = configuration();
  const { north, south, east, west, zoom } = bounds;
  if (![north, south, east, west, zoom].every(Number.isFinite) ||
    north <= south || north >= 90 || south <= -90 ||
    east < -180 || east > 180 || west < -180 || west > 180 ||
    !Number.isInteger(zoom) || zoom < 0 || zoom > 22) {
    throw new GoogleMapTilesError("Invalid map viewport.", 400);
  }
  const token = readSession(session, secret, now);
  const url = new URL("https://tile.googleapis.com/tile/v1/viewport");
  for (const [name, value] of Object.entries({ session: token, key, zoom, north, south, east, west })) {
    url.searchParams.set(name, String(value));
  }
  const response = await fetcher(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new GoogleMapTilesError("Google satellite attribution is unavailable.", providerStatus(response.status));
  const data = await response.json() as { copyright?: unknown };
  // Google can return an empty string when a zoom has no additional credits.
  if (typeof data?.copyright !== "string" || data.copyright.length > 500) {
    throw new GoogleMapTilesError("Google satellite returned invalid attribution.");
  }
  return data.copyright.trim();
}
