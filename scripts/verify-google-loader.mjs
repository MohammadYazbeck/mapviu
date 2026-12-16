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
  const tile = readFileSync("public/pwa-icon-192.png");
  let failedTile, recovered = false;
  await page.route("**/api/map-tiles/session", route => {
    sessions++;
    if (denied) return route.fulfill({ status: 429 });
    return sessions < 3 ? route.fulfill({ status: 502 }) : route.fulfill({ json: { session: "test" } });
  });
  await page.route("**/api/map-tiles/viewport?*", route =>
    ++credits === 1 ? route.fulfill({ status: 502 }) : route.fulfill({ json: { copyright: "Test attribution" } }));
  await page.route("**/api/map-tiles/*/*/*?*", route => {
    const url = route.request().url();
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
  const google = page.getByRole("button", { name: "Google", exact: true });
  const loader = page.getByText("Loading Google satellite...");
  await loader.waitFor();
  await page.locator(".leaflet-control-attribution").getByText("Test attribution", { exact: false }).or(
    page.locator(".leaflet-control-attribution").filter({ hasText: "Test attribution" })
  ).first().waitFor();
  await loader.waitFor({ state: "hidden" });
  assert.equal(sessions, 3);
  assert.equal(street, 0);
  assert.ok(recovered);
  assert.equal(await google.getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "Street", exact: true }).click();
  denied = true;
  await google.click();
  const retry = page.getByRole("button", { name: "Retry" });
  await retry.waitFor();
  assert.equal(sessions, 4);
  assert.ok(street > 0);
  denied = false;
  await retry.click();
  await page.locator(".leaflet-control-attribution").filter({ hasText: "Test attribution" }).waitFor();
  assert.equal(sessions, 5);
  console.log("Google loader, session, tile and attribution retries, manual Street and recovery passed.");
} finally {
  await browser.close();
}
