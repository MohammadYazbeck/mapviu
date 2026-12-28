import assert from "node:assert/strict";
import { chromium } from "playwright";
import axe from "axe-core";
import { readFileSync } from "node:fs";

const origin = "http://localhost:3000";
const parcels = JSON.parse(readFileSync("private/data/parcels_wgs84.geojson", "utf8")).features;
const counts = new Map();
for (const parcel of parcels) if (parcel.properties.number) counts.set(parcel.properties.number, (counts.get(parcel.properties.number) ?? 0) + 1);
const uniqueParcel = [...counts].find(([, count]) => count === 1)?.[0];
assert.ok(uniqueParcel);
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  for (const width of [320, 390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 850 } });
    await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
    const page = await context.newPage();
    if (width === 390) {
      page.on("requestfailed", (request) => {
        if (request.url().includes("tile.googleapis.com")) console.log(`Google tile request failed: ${request.failure()?.errorText}`);
      });
      page.on("response", (response) => {
        if (response.url().includes("tile.googleapis.com")) console.log(`Google tile response: ${response.status()}`);
      });
    }
    await page.route("**/api/places", async (route) => {
      const body = route.request().postDataJSON();
      if (body.action === "autocomplete") {
        assert.equal(body.input, "Damascus");
        await route.fulfill({ json: { suggestions: [{ id: "place-1", name: "Damascus", address: "Syria" }] } });
      } else {
        assert.equal(body.action, "details");
        await route.fulfill({ json: { location: { latitude: 33.5138, longitude: 36.2765 } } });
      }
    });
    await page.route("**/api/geocoding", async (route) => {
      const body = route.request().postDataJSON();
      assert.ok(Number.isFinite(body.latitude) && Number.isFinite(body.longitude));
      await route.fulfill({ json: { locality: "Yafour" } });
    });
    await page.goto(origin);
    const parcel = page.getByRole("button", { name: "Parcel", exact: true });
    await parcel.waitFor();
    assert.equal(await parcel.getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "Place", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search a place" }).fill("Damascus");
    await page.getByRole("button", { name: /Damascus.*Syria/ }).waitFor();
    await page.addScriptTag({ content: axe.source });
    const audit = await page.evaluate(async () => window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    }));
    assert.deepEqual(audit.violations.map((violation) => violation.id), []);
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
    if (width === 390) await page.screenshot({ path: "data/place-search-mobile.png" });
    await page.getByRole("button", { name: /Damascus.*Syria/ }).click();
    await page.getByRole("button", { name: "Map settings", exact: true }).waitFor();
    if (width === 390) {
      await page.waitForTimeout(10000);
      const tiles = await page.locator(".leaflet-tile").evaluateAll((images) => ({
        total: images.length, loaded: images.filter((image) => image.complete && image.naturalWidth > 0).length,
      }));
      console.log(`Map tiles after place selection: ${tiles.loaded}/${tiles.total} loaded`);
      await page.screenshot({ path: "data/place-selected-mobile.png" });
    }
    assert.equal(await page.getByRole("searchbox", { name: "Search a place" }).inputValue(), "Damascus");
    await page.getByRole("button", { name: "Parcel", exact: true }).click();
    const parcelSearch = page.getByRole("searchbox", { name: "Parcel number" });
    await parcelSearch.fill("999999");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "No parcel found with number" }).waitFor();
    await parcelSearch.fill("355");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const duplicate = page.getByRole("button", { name: /355 · Yafour/ }).first();
    await duplicate.waitFor();
    await duplicate.click();
    await page.getByRole("button", { name: "Close parcel details" }).waitFor();
    await page.getByText("Yafour", { exact: false }).last().waitFor();
    await page.getByText("Area (donums):", { exact: false }).waitFor();
    await page.getByRole("button", { name: "Close parcel details" }).click();
    await parcelSearch.fill(uniqueParcel);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("button", { name: "Close parcel details" }).waitFor();
    assert.equal(await page.locator(".parcel-dimension-label").count(), 0);
    await context.close();
  }
  const arabic = await browser.newContext({ viewport: { width: 390, height: 850 } });
  await arabic.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  const arabicPage = await arabic.newPage();
  await arabicPage.goto(origin);
  await arabicPage.getByRole("button", { name: "مكان" }).click();
  assert.equal(await arabicPage.getByRole("searchbox", { name: "ابحث عن مكان" }).count(), 1);
  assert.ok((await arabicPage.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  await arabic.close();
  const context = await browser.newContext();
  const sessionToken = crypto.randomUUID();
  const response = await context.request.post(`${origin}/api/places`, { data: {
    action: "autocomplete", input: "Damascus", sessionToken,
    center: { latitude: 33.51, longitude: 36.28 }, language: "en",
  } });
  const result = await response.json();
  console.log(`Live Places response: ${response.status()}${response.ok() ? `, ${result.suggestions.length} suggestions` : `, ${result.error}`}`);
  assert.equal(response.status(), 200);
  const placeId = result.suggestions[0]?.id;
  assert.ok(placeId);
  const detail = await context.request.post(`${origin}/api/places`, { data: {
    action: "details", placeId, sessionToken,
  } });
  const detailResult = await detail.json();
  console.log(`Live place details: ${detail.status()}${detail.ok() ? ", coordinates received" : `, ${detailResult.error}`}`);
  assert.equal(detail.status(), 200);
  assert.ok(Number.isFinite(detailResult.location.latitude));
  await context.close();
  console.log("Place search passed at mobile and desktop widths.");
} finally {
  await browser.close();
}
