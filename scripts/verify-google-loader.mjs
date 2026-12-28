import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const email = "broker.alpha@mapviu.test";
const password = readFileSync("TEST_ACCOUNTS.local.md", "utf8").split("\n")
  .find(row => row.includes(email)).split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(12000);
  await page.context().addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  await page.goto(origin + "/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.locator("form button").last().click();
  await page.waitForURL(origin + "/broker");
  let sessions = 0, credits = 0, street = 0, denied = false;
  let blockTiles = false, blockCredits = false, tileRequests = 0;
  const tile = readFileSync("public/pwa-icon-192.png");
  let failedTile, recovered = false;
  await page.route("**/api/map-tiles/session", route => {
    sessions++;
    if (denied) return route.fulfill({ status: 429 });
    return sessions < 3 ? route.fulfill({ status: 502 }) : route.fulfill({ json: { session: "test" } });
  });
  let copyright = "Test attribution";
  await page.route("**/api/map-tiles/viewport?*", route =>
    ++credits === 1 || blockCredits ? route.fulfill({ status: 502 }) : route.fulfill({ json: { copyright } }));
  await page.route("**/api/map-tiles/*/*/*?*", route => {
    const url = route.request().url();
    tileRequests++;
    if (blockTiles) return route.fulfill({ status: 403 });
    if (!failedTile) {
      failedTile = url;
      return route.fulfill({ status: 502 });
    }
    if (url === failedTile) recovered = true;
    return route.fulfill({ contentType: "image/png", body: tile });
  });
  await page.route("**/*.tile.openstreetmap.org/**", route => {
    street++;
    return route.fulfill({ contentType: "image/png", body: tile });
  });
  await page.goto(origin);
  const settings = page.getByRole("button", { name: "Map settings" });
  const google = page.getByRole("button", { name: "Google Satellite", exact: true });
  const streetMap = page.getByRole("button", { name: "Street map", exact: true });
  async function switchMap(button) {
    await settings.click();
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    await page.keyboard.press("Escape");
  }
  const loader = page.getByText("Loading Google satellite...");
  await loader.waitFor();
  await page.locator(".leaflet-control-attribution").filter({ hasText: "Test attribution" }).waitFor();
  await loader.waitFor({ state: "hidden" });
  assert.equal(sessions, 3);
  assert.equal(street, 0);
  assert.ok(recovered);
  await settings.click();
  assert.equal(await google.getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  await switchMap(streetMap);
  denied = true;
  await switchMap(google);
  const retry = page.getByRole("button", { name: "Retry" });
  await retry.waitFor();
  assert.equal(sessions, 4);
  assert.ok(street > 0);
  denied = false;
  await retry.click();
  await page.locator(".leaflet-control-attribution").filter({ hasText: "Test attribution" }).waitFor();
  assert.equal(sessions, 5);
  await switchMap(streetMap);
  blockCredits = true;
  await switchMap(google);
  await retry.waitFor();
  assert.equal(sessions, 6, "Attribution failure must not start another session");
  assert.ok(await page.locator(".leaflet-tile-pane img.leaflet-tile-loaded").count() > 0);
  blockCredits = false;
  const loadedTiles = tileRequests;
  await retry.click();
  await page.locator(".leaflet-control-attribution").filter({ hasText: "Test attribution" }).waitFor();
  assert.equal(tileRequests, loadedTiles);
  assert.equal(sessions, 6);
  copyright = "";
  const attribution = page.locator(".leaflet-control-attribution");
  await page.mouse.move(180, 400);
  await page.mouse.wheel(0, -180);
  await attribution.filter({ hasText: "Test attribution" }).waitFor({ state: "hidden" });
  assert.match(await attribution.innerText(), /Google Maps/);
  assert.equal(await retry.count(), 0);
  assert.equal(await loader.count(), 0);
  copyright = "Test attribution";
  await page.mouse.wheel(0, 180);
  await attribution.filter({ hasText: "Test attribution" }).waitFor();
  assert.equal(sessions, 6);
  await switchMap(streetMap);
  blockTiles = true;
  await switchMap(google);
  await retry.waitFor();
  const before = tileRequests;
  await page.waitForTimeout(1000);
  assert.equal(tileRequests, before, "Denied tiles must not cause retry storms");
  assert.equal(sessions, 7);
  blockTiles = false;
  copyright = "";
  const previousCredits = credits;
  await retry.click();
  await loader.waitFor({ state: "hidden" });
  await page.locator(".leaflet-tile-pane img.leaflet-tile-loaded").first().waitFor();
  assert.equal(credits, previousCredits + 1);
  assert.match(await attribution.innerText(), /Google Maps/);
  assert.equal(await retry.count(), 0);
  await switchMap(streetMap);
  await page.route("**/api/map-tiles/session", async route => {
    await new Promise(resolve => setTimeout(resolve, 600));
    await route.fulfill({ json: { session: "late" } });
  });
  await switchMap(google);
  await loader.waitFor();
  await switchMap(streetMap);
  await page.waitForTimeout(800);
  assert.equal(await loader.count(), 0);
  await settings.click();
  assert.equal(await streetMap.getAttribute("aria-pressed"), "true");
  const beforeReload = sessions;
  await page.reload();
  await settings.click();
  assert.equal(await streetMap.getAttribute("aria-pressed"), "true");
  assert.equal(sessions, beforeReload);
  console.log("Google loader, session, tile and attribution retries, manual Street and recovery passed.");
} finally {
  await browser.close();
}
