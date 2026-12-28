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
  const mobile = process.argv.includes("--mobile");
  const context = await browser.newContext(mobile ? {
    viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true,
  } : {});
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
  if (mobile) {
    let unavailable = true;
    let downloads = 0;
    const zooms = [];
    const image = readFileSync("public/pwa-icon-192.png");
    await page.route("**/api/map/data/parcels_wgs84.geojson", route => {
      if (unavailable) return route.fulfill({ status: 503 });
      downloads++;
      return route.continue();
    });
    await page.route("**/api/map-tiles/**", route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/session")) return route.fulfill({ json: { session: "test" } });
      if (url.pathname.endsWith("/viewport")) {
        zooms.push(Number(url.searchParams.get("zoom")));
        return route.fulfill({ json: { copyright: "Test credits" } });
      }
      return route.fulfill({ contentType: "image/png", body: image });
    });
    await page.goto(origin);
    await page.getByText("Could not load properties.").waitFor({ timeout: 8000 });
    unavailable = false;
    await page.getByRole("button", { name: "Retry" }).click();
    const credits = page.locator(".leaflet-control-attribution").filter({ hasText: "Test credits" });
    await credits.waitFor();
    const input = page.locator('input[type="search"]');
    await input.tap();
    assert.ok(await input.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
    await input.blur();
    const pane = page.locator(".leaflet-map-pane");
    const offset = () => pane.evaluate(el => el.getBoundingClientRect().left);
    const initial = await offset();
    const client = await context.newCDPSession(page);
    const touch = (type, ...xs) => client.send("Input.dispatchTouchEvent", {
      type, touchPoints: xs.map((x, id) => ({ x, y: 390, id })),
    });
    await touch("touchStart", 90, 280);
    await touch("touchMove", 135, 235);
    await page.waitForTimeout(100);
    await touch("touchEnd");
    await page.waitForTimeout(900);
    assert.ok(zooms.at(-1) < zooms[0], "Pinch should zoom out");
    const beforeDrag = zooms.length;
    await touch("touchStart", 100);
    await touch("touchMove", 140);
    await touch("touchMove", 210);
    await touch("touchEnd");
    // Leaflet sends the new viewport after drag inertia ends.
    for (let i = 0; i < 50 && zooms.length === beforeDrag; i++) await page.waitForTimeout(100);
    assert.ok(zooms.length > beforeDrag);
    const moved = await offset();
    assert.notEqual(moved, initial);
    const zoom = zooms.at(-1);
    await context.setOffline(true);
    const notice = page.getByText("Connection lost", { exact: true });
    await notice.waitFor();
    await page.route("**/api/places", route => {
      const { input } = route.request().postDataJSON();
      if (input === "Error") return route.fulfill({ status: 503 });
      const suggestions = input === "Yaf" ? [{ id: "1", name: "Yafour" }] : [];
      return route.fulfill({ json: { suggestions } });
    });
    await input.fill("Yaf");
    await input.blur();
    await context.setOffline(false);
    await notice.waitFor({ state: "hidden" });
    await credits.waitFor();
    assert.ok(Math.abs(await offset() - moved) < 1);
    assert.equal(zooms.at(-1), zoom);
    assert.equal(downloads, 1);
    await page.getByRole("button", { name: "Yafour" }).waitFor({ timeout: 5000 });
    await input.fill("Error");
    await page.getByText("Place search unavailable.").waitFor({ timeout: 5000 });
    await input.fill("Unknown");
    await page.getByText("No places found.").waitFor({ timeout: 5000 });
    console.log("Mobile download retry, focus, pinch, drag and reconnection passed.");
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
  if (process.argv.includes("--pins")) {
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      await page.getByRole("button", { name: "Show my listings" }).click();
      const marker = page.locator(".property-pin-icon").first();
      await marker.click({ timeout: 8000 });
      const links = page.locator('.leaflet-popup a[href^="/broker/listings/"]');
      await links.first().waitFor({ timeout: 5000 });
      assert.equal(await page.getByRole("button", { name: "Close property details" }).count(), 0);
      const url = await links.first().getAttribute("href");
      assert.equal((await context.request.get(origin + url)).status(), 200);
      console.log("Listing pin and broker link verified at", width);
      await page.locator(".leaflet-popup-close-button").click();
    }
  }
  if (process.argv.includes("--results")) {
    await page.route("**/api/geocoding", route => route.fulfill({ json: { locality: "Yafour" } }));
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      await page.getByRole("button", { name: "Site plan", exact: true }).click();
      const input = page.getByRole("searchbox");
      await input.fill("٢٤٤");
      await input.press("Enter");
      const results = page.getByRole("button", { name: /Property number 244/ });
      await results.first().waitFor();
      assert.equal(await results.count(), 3);
      await results.first().click();
      const counter = page.getByRole("button", { name: "Search results: 1 of 3" });
      await counter.waitFor();
      assert.equal(await results.count(), 0);
      assert.equal(await input.inputValue(), "244");
      const directions = page.locator('a[href*="maps/dir"]');
      const first = await directions.getAttribute("href");
      await page.getByRole("button", { name: "Next result" }).click();
      assert.notEqual(await directions.getAttribute("href"), first);
      await page.getByRole("button", { name: "Search results: 2 of 3" }).click();
      assert.equal(await results.count(), 3);
      assert.equal(await results.nth(1).getAttribute("aria-current"), "true");
      await results.nth(2).click();
      await page.getByRole("button", { name: "Next result" }).click();
      await counter.waitFor();
      assert.equal(await directions.getAttribute("href"), first);
      await context.setOffline(true);
      const notice = page.getByText("Connection lost", { exact: true });
      await notice.waitFor();
      await page.getByRole("button", { name: "Previous result" }).click();
      const third = page.getByRole("button", { name: "Search results: 3 of 3" });
      await third.waitFor();
      const offlineDestination = await directions.getAttribute("href");
      await context.setOffline(false);
      await notice.waitFor({ state: "hidden" });
      await page.getByRole("region", { name: "Property details" }).getByText(/Locality: Yafour/).waitFor({ timeout: 5000 });
      assert.equal(await input.inputValue(), "244");
      assert.ok(await third.isVisible());
      assert.equal(await directions.getAttribute("href"), offlineDestination);
      console.log("Number search and result navigation verified at", width);
      if (process.argv.includes("--create")) {
        const destination = await directions.getAttribute("href");
        await page.getByText("Locality: Yafour", { exact: false }).first().waitFor();
        await page.getByRole("link", { name: "Add listing", exact: true }).click({ timeout: 5000 });
        const form = page.getByRole("main").locator("form:visible").filter({ has: page.locator('[name="propertyType"]') });
        const step = name => form.getByRole("button", { name, exact: true }).click();
        await form.getByText("Attached", { exact: true }).waitFor({ state: "attached", timeout: 8000 });
        await step("Location");
        await form.getByText("Attached", { exact: true }).waitFor({ timeout: 8000 });
        assert.equal(await form.locator('[name="propertyType"]:checked').inputValue(), "land");
        assert.equal(await form.locator('[name="city"]').inputValue(), "Yafour");
        await step("Pricing & area");
        const area = form.locator('[name="areaSquareMeters"]');
        const original = Number(await area.inputValue());
        assert.ok(original > 0);
        await area.fill("300");
        assert.ok(await form.getByText("Total land area:", { exact: false }).first().isVisible());
        await step("Basics");
        await form.locator(".listing-types label").filter({ hasText: "Apartment" }).click();
        assert.equal(await area.inputValue(), "300");
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await page.waitForURL(origin + "/");
        await directions.waitFor();
        assert.equal(await directions.getAttribute("href"), destination);
        assert.equal(await input.inputValue(), "244");
        assert.ok(await third.isVisible());
        console.log("Map listing defaults and return verified at", width);
      }
    }
    // A fresh context restores persistent browser data but has no session storage.
    const restored = await browser.newContext({ storageState: await context.storageState() });
    const reopened = await restored.newPage();
    await reopened.route("**/api/geocoding", route => route.fulfill({ json: { locality: "Yafour" } }));
    await reopened.route("**/api/map-tiles/**", route => route.abort());
    const readView = tab => tab.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith("mapivu.map.view.") && !key.endsWith(":search"));
      return JSON.parse(localStorage.getItem(key));
    });
    const before = await readView(page);
    await reopened.goto(origin);
    await reopened.getByRole("button", { name: "Search results: 3 of 3" }).waitFor({ timeout: 8000 });
    assert.equal(await reopened.getByRole("searchbox").inputValue(), "244");
    const after = await readView(reopened);
    assert.equal(after.zoom, before.zoom);
    assert.equal(after.index, before.index);
    assert.ok(Math.abs(after.lat - before.lat) < 0.0001 && Math.abs(after.lng - before.lng) < 0.0001);
    await reopened.getByRole("button", { name: "Next result" }).click();
    await reopened.getByRole("button", { name: "Search results: 1 of 3" }).waitFor();
    await reopened.getByRole("button", { name: "Close property details" }).click();
    await reopened.getByRole("button", { name: "See whole map" }).click();
    await reopened.reload();
    await reopened.getByRole("button", { name: "See whole map" }).waitFor();
    assert.equal(await reopened.getByRole("searchbox").inputValue(), "");
    assert.equal((await readView(reopened)).index, null);
    await restored.close();
    console.log("Persistent map view, result navigation and reset verified.");
  }
  console.log("Map access verified: public landing, protected parcel data, signed-in broker map.");
  await context.close();
} finally {
  await browser.close();
}
