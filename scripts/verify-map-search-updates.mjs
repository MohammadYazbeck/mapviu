import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const account = readFileSync("TEST_ACCOUNTS.local.md", "utf8")
  .split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = account?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password);

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  // Keep the Next.js dev badge from intercepting the bottom-left map controls.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = "nextjs-portal { display: none !important; }";
    document.head.append(style);
  }));
  await page.route("**/api/map-tiles/session", (route) => route.fulfill({ status: 502, json: { error: "Unavailable" } }));
  await page.route("**/api/geocoding", (route) => route.fulfill({ json: { locality: "Yafour" } }));
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(`${origin}/broker`);
  await page.screenshot({ path: join(tmpdir(), "mapivu-broker-map-banner-mobile.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: join(tmpdir(), "mapivu-broker-map-banner-desktop.png") });
  await page.setViewportSize({ width: 375, height: 667 });
  const data = await (await context.request.get(`${origin}/api/map/data/parcels_wgs84.geojson`)).json();
  const counts = new Map();
  for (const feature of data.features) {
    const number = feature.properties.number;
    if (number && /^\d+$/.test(number)) counts.set(number, (counts.get(number) ?? 0) + 1);
  }
  const number = [...counts].find(([, count]) => count > 1)?.[0];
  assert.ok(number, "Expected a duplicated numeric property number in map data");

  await page.goto(origin);
  await page.getByRole("button", { name: "Site plan" }).waitFor();
  await page.getByRole("button", { name: "Map settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Map settings" });
  const boundaries = dialog.getByRole("switch", { name: "Property boundaries" });
  const numbers = dialog.getByRole("switch", { name: "Property numbers" });
  const pins = dialog.getByRole("switch", { name: "My listing pins" });
  for (const toggle of [boundaries, numbers, pins]) assert.ok(await toggle.isChecked());
  assert.equal(await dialog.getByRole("button", { name: "Google Satellite" }).getAttribute("aria-pressed"), "true");
  await dialog.screenshot({ path: join(tmpdir(), "mapivu-settings-mobile.png") });
  await boundaries.click();
  assert.ok(await numbers.isDisabled());
  await boundaries.click();
  assert.ok(await numbers.isChecked());
  await numbers.click();
  await pins.click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".property-pin-icon").count(), 0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.getByRole("button", { name: "Map settings" }).click();
  assert.ok(await boundaries.isChecked());
  assert.ok(!await numbers.isChecked());
  assert.ok(!await pins.isChecked());
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const zoomText = page.locator(".mapivu-map").getByText(/^Zoom:/);
  await zoomText.waitFor();
  const fittedZoom = await zoomText.textContent();
  const mapBox = await page.locator(".leaflet-container").boundingBox();
  assert.ok(mapBox);
  await page.mouse.move(mapBox.x + mapBox.width / 2, mapBox.y + mapBox.height / 2);
  await page.mouse.wheel(0, -1000);
  await page.waitForTimeout(500);
  const changedZoom = await zoomText.textContent();
  assert.notEqual(changedZoom, fittedZoom);
  await page.getByRole("button", { name: "See whole map" }).click();
  await page.waitForTimeout(500);
  assert.notEqual(await zoomText.textContent(), changedZoom, "Whole-map button should change the zoom after navigation");
  await page.setViewportSize({ width: 375, height: 667 });
  await page.screenshot({ path: join(tmpdir(), "mapivu-map-controls-mobile.png") });
  const attributionClear = await page.evaluate(() => {
    const attribution = document.querySelector(".leaflet-control-attribution")?.getBoundingClientRect();
    const action = document.querySelector('[aria-label="See whole map"]')?.getBoundingClientRect();
    return Boolean(attribution && action && attribution.bottom < action.top);
  });
  assert.ok(attributionClear, "Map attribution should not overlap the bottom actions");
  await page.setViewportSize({ width: 280, height: 568 });
  const bottomControlsClear = await page.evaluate(() => {
    const properties = document.querySelector('[aria-label="Map settings"]')?.getBoundingClientRect();
    const fit = document.querySelector('[aria-label="See whole map"]')?.getBoundingClientRect();
    return Boolean(properties && fit && properties.right < fit.left && document.documentElement.scrollWidth <= innerWidth + 1);
  });
  assert.ok(bottomControlsClear, "Bottom map actions should fit a 280px viewport");
  await page.setViewportSize({ width: 375, height: 667 });
  await page.getByRole("button", { name: "Site plan" }).click();
  const arabicDigits = number.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
  await page.getByRole("searchbox", { name: "Property number" }).fill(arabicDigits);
  assert.equal(await page.getByRole("searchbox", { name: "Property number" }).inputValue(), number);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const results = page.locator("ul").filter({ has: page.getByText("Property number", { exact: false }) });
  await page.getByText("Locality: Yafour").first().waitFor();
  assert.ok(await results.locator("button").count() >= 2);
  assert.ok(!(await results.first().innerText()).includes("Zone"));
  await results.first().locator("button").first().click();
  await page.getByRole("button", { name: "Close property details" }).waitFor();
  assert.equal(await results.count(), 0);
  await page.getByRole("button", { name: /Search results: 1 of/ }).click();
  await results.first().locator("button").nth(1).click();
  await page.getByRole("button", { name: /Search results: 2 of/ }).click();
  assert.equal(await results.first().locator("button").nth(1).getAttribute("aria-current"), "true");
  assert.doesNotMatch(await page.locator(".mapivu-map").innerText(), /\bAvailable\b/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await context.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  await page.reload();
  await page.getByRole("button", { name: "إعدادات الخريطة" }).click();
  assert.ok(!await page.getByRole("switch", { name: "أرقام العقارات" }).isChecked());
  await page.getByRole("dialog").screenshot({ path: join(tmpdir(), "mapivu-settings-ar.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "مخطط" }).click();
  await page.getByRole("searchbox", { name: "رقم العقار" }).fill(arabicDigits);
  await page.getByRole("button", { name: "بحث", exact: true }).click();
  await page.getByText("المنطقة: Yafour").first().waitFor();
  assert.ok((await page.locator(".mapivu-map").innerText()).includes(number));
  await page.screenshot({ path: join(tmpdir(), "mapivu-map-results-arabic.png") });
  console.log(`Map search and controls verified with duplicate property ${number}.`);
  await context.close();
} finally {
  await browser.close();
}
