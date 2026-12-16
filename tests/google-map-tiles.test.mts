import assert from "node:assert/strict";
import { test } from "node:test";
import { createSatelliteSession, sharedSatelliteSession, getSatelliteAttribution, getSatelliteTile, GoogleMapTilesError } from "../src/lib/google-map-tiles";

process.env.GOOGLE_MAP_TILES_API_KEY = "server-tile-key";
process.env.BETTER_AUTH_SECRET = "a".repeat(64);

const now = Date.parse("2026-12-03T12:00:00Z");
const expiry = Math.floor((now + 60_000) / 1000);

function sessionFetcher(url: RequestInfo | URL, options?: RequestInit) {
  assert.equal(String(url), "https://tile.googleapis.com/v1/createSession?key=server-tile-key");
  assert.equal(options?.method, "POST");
  assert.deepEqual(JSON.parse(String(options?.body)), {
    mapType: "satellite", language: "ar", region: "SY", highDpi: true,
  });
  return Promise.resolve(Response.json({ session: "google-session-token", expiry: String(expiry) }));
}

test("tile sessions keep the API key on the server and preserve display options", async () => {
  const session = await createSatelliteSession("ar", sessionFetcher as typeof fetch, now);
  assert.equal(session.includes("server-tile-key"), false);

  const tile = await getSatelliteTile(10, 620, 410, session, async (url) => {
    assert.equal(String(url), "https://tile.googleapis.com/v1/2dtiles/10/620/410?session=google-session-token&key=server-tile-key");
    return new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-type": "image/png", "cache-control": "private, max-age=120" },
    });
  }, now);
  assert.equal(tile.headers.get("content-type"), "image/png");
  assert.equal(tile.headers.get("cache-control"), "private, max-age=120");
  assert.deepEqual(new Uint8Array(await tile.arrayBuffer()), new Uint8Array([1, 2, 3]));
});

test("session reuse coalesces requests, expires early and never caches failures", async () => {
  let calls = 0;
  const fetcher = async () => {
    calls++;
    if (calls === 1) return Response.json({}, { status: 403 });
    return Response.json({ session: "token-" + calls, expiry: String(expiry) });
  };
  await assert.rejects(sharedSatelliteSession("ar", fetcher, now), { status: 403 });
  const [a, b] = await Promise.all([sharedSatelliteSession("ar", fetcher, now), sharedSatelliteSession("ar", fetcher, now)]);
  assert.equal(a, b);
  assert.equal(await sharedSatelliteSession("ar", fetcher, now + 5000), a);
  assert.equal(calls, 2);
  assert.notEqual(await sharedSatelliteSession("en", fetcher, now), a);
  assert.notEqual(await sharedSatelliteSession("ar", fetcher, now + 31000), a);
});

test("Google errors expose a useful reason without exposing the API key", async () => {
  await assert.rejects(createSatelliteSession("ar", async () => Response.json({
    error: { message: "Key server-tile-key cannot access this service", details: [{ reason: "ACCESS_DENIED" }] },
  }, { status: 403 }), now), (error) => error instanceof GoogleMapTilesError &&
    error.message.includes("ACCESS_DENIED") && !error.message.includes("server-tile-key"));
});

test("tile proxy rejects forged, expired, and invalid tile requests", async () => {
  const session = await createSatelliteSession("ar", sessionFetcher as typeof fetch, now);
  const forbiddenFetch = async () => { throw new Error("must not reach Google"); };
  for (const [z, x, y, token, time] of [
    [10, 620, 410, `${session}x`, now],
    [10, 620, 410, session, now + 60_000],
    [10, 1024, 410, session, now],
    [23, 620, 410, session, now],
  ] as const) {
    await assert.rejects(getSatelliteTile(z, x, y, token, forbiddenFetch as typeof fetch, time),
      (error) => error instanceof GoogleMapTilesError && error.status === 400);
  }
});

test("tile proxy rejects non-image responses", async () => {
  const session = await createSatelliteSession("ar", sessionFetcher as typeof fetch, now);
  await assert.rejects(getSatelliteTile(10, 620, 410, session,
    async () => new Response("error", { headers: { "content-type": "text/plain" } }), now),
  (error) => error instanceof GoogleMapTilesError && error.status === 502);
});

test("viewport attribution comes from Google for the visible bounds", async () => {
  const session = await createSatelliteSession("ar", sessionFetcher as typeof fetch, now);
  const copyright = await getSatelliteAttribution({
    north: 33.6, south: 33.4, east: 36.2, west: 36.0, zoom: 14,
  }, session, async (url) => {
    const request = new URL(String(url));
    assert.equal(request.origin + request.pathname, "https://tile.googleapis.com/tile/v1/viewport");
    assert.equal(request.searchParams.get("session"), "google-session-token");
    assert.equal(request.searchParams.get("key"), "server-tile-key");
    assert.equal(request.searchParams.get("zoom"), "14");
    return Response.json({ copyright: "Map data Google Maps, provider" });
  }, now);
  assert.equal(copyright, "Map data Google Maps, provider");
  const overview = { north: 33.6, south: 33.4, east: 36.2, west: 36, zoom: 12 };
  assert.equal(await getSatelliteAttribution(overview, session,
    async () => Response.json({ copyright: "", maxZoomRects: [] }), now), "");
  for (const body of [{}, { copyright: null }, { copyright: 42 }]) {
    await assert.rejects(getSatelliteAttribution(overview, session, async () => Response.json(body), now),
      (error) => error instanceof GoogleMapTilesError && error.status === 502);
  }
  await assert.rejects(getSatelliteAttribution({
    north: 33.4, south: 33.6, east: 36.2, west: 36.0, zoom: 14,
  }, session, async () => { throw new Error("must not reach Google"); }, now),
  (error) => error instanceof GoogleMapTilesError && error.status === 400);
});
