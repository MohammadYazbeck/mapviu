import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const account = readFileSync("TEST_ACCOUNTS.local.md", "utf8")
  .split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
assert.ok(account, "Local broker test account is missing.");
const password = account.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password, "Local broker test password is missing.");

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const context = await browser.newContext();
  const signedOut = await context.request.get(origin, { maxRedirects: 0 });
  assert.equal(signedOut.status(), 200);
  assert.match(await signedOut.text(), /MAPIVU/);
  assert.equal((await context.request.get(`${origin}/data/parcels_wgs84.geojson`)).status(), 404);
  assert.equal((await context.request.get(`${origin}/api/map/data/parcels_wgs84.geojson`)).status(), 401);
  assert.equal((await context.request.get(`${origin}/api/map-tiles/14/9871/6642?session=invalid`)).status(), 401);
  assert.equal((await context.request.post(`${origin}/api/places`, { data: {} })).status(), 401);
  assert.equal((await context.request.post(`${origin}/api/geocoding`, { data: {} })).status(), 401);

  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(`${origin}/broker`, { timeout: 10000 }).catch(async () => {
    const alerts = await page.getByRole("alert").allTextContents();
    throw new Error(`Sign-in stayed on ${page.url()}: ${alerts.join("; ") || "no error shown"}`);
  });

  const parcels = await context.request.get(`${origin}/api/map/data/parcels_wgs84.geojson`);
  assert.equal(parcels.status(), 200);
  assert.ok((await parcels.json()).features.length > 0);
  if (process.argv.includes("--google")) {
    const response = await context.request.post(`${origin}/api/map-tiles/session`, { data: { language: "en" } });
    if (!response.ok()) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(`Google tile session failed with HTTP ${response.status()}: ${failure.diagnostic ?? failure.error ?? "unknown"}`);
    }
    const { session } = await response.json();
    assert.ok(session);
    const zoom = 14;
    const latitude = 33.51 * Math.PI / 180;
    const x = Math.floor((36.11 + 180) / 360 * 2 ** zoom);
    const y = Math.floor((1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * 2 ** zoom);
    const tile = await context.request.get(`${origin}/api/map-tiles/${zoom}/${x}/${y}?session=${encodeURIComponent(session)}`);
    assert.equal(tile.status(), 200, `Google tile failed with HTTP ${tile.status()}`);
    assert.match(tile.headers()["content-type"] ?? "", /^image\/(png|jpeg)$/);
    console.log("Google satellite session and tile verified through the local server.");
  }
  if (process.argv.includes("--credits")) {
    const calls = [];
    let status = 429;
    let attempts = 0;
    await page.route("**/api/map-tiles/**", route => {
      const path = new URL(route.request().url()).pathname.split("/")[3];
      calls.push(path);
      if (path === "session") return route.fulfill({ json: { session: "test" } });
      if (path === "viewport") {
        if (++attempts === 1) return route.fulfill({ status, headers: { "Retry-After": "1" } });
        return route.fulfill({ json: { copyright: "Test credits" } });
      }
      return route.fulfill({ contentType: "image/png", body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
    });
    for (status of [429, 502]) {
      attempts = 0;
      calls.length = 0;
      await page.goto(origin);
      await page.locator(".leaflet-control-attribution").filter({ hasText: "Test credits" }).waitFor({ timeout: 10000 });
      assert.deepEqual(calls.slice(0, 2), ["session", "viewport"]);
      assert.equal(calls.filter(path => path === "session").length, 1);
      assert.equal(attempts, 2);
      assert.ok(calls.some(path => /^\d+$/.test(path)));
      console.log("Credits recovered from", status, "without restarting satellite.");
    }
  }
  await page.goto(origin);
  await page.locator(".leaflet-container").waitFor();
  console.log("Map access verified: public landing, protected parcel data, signed-in broker map.");
  await context.close();
} finally {
  await browser.close();
}
