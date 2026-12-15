import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerLine = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const brokerPassword = brokerLine?.split("|")[3]?.trim().replaceAll("`", "");
const adminPassword = accounts.split("## Admin")[1]?.match(/- Password:\s*`([^`]+)`/)?.[1];
assert.ok(brokerPassword && adminPassword);

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  for (const [email, password, dashboard] of [
    ["broker.alpha@mapviu.test", brokerPassword, "/broker"],
    ["admin@mapviu.test", adminPassword, "/admin"],
  ]) {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
    await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}/sign-in`);
    await page.getByRole("button", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: "العربية" }).click();
    await page.waitForFunction(() => document.documentElement.dir === "rtl");
    await page.getByRole("heading", { name: "دخول الوسطاء" }).waitFor();
    await page.getByRole("button", { name: "اللغة" }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await page.waitForFunction(() => document.documentElement.dir === "ltr");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await page.waitForURL(`${origin}${dashboard}`);

    for (const [width, height] of [[280, 568], [320, 480], [320, 568], [375, 667], [768, 450], [768, 1024], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, `${dashboard} has ${overflow}px horizontal overflow at ${width}x${height}`);
      if (width === 320 && height === 568) await page.screenshot({ path: join(tmpdir(), `mapivu-${dashboard.slice(1)}-mobile.png`), fullPage: true });
    }

    await page.setViewportSize({ width: 320, height: 568 });
    if (dashboard === "/admin") {
      await page.route("**/api/map-tiles/session", (route) => route.fulfill({ status: 502, json: { error: "Unavailable" } }));
    } else {
      await page.route("**/api/places", (route) => {
        const body = route.request().postDataJSON();
        if (body.action === "autocomplete") {
          assert.equal(body.input, "Yafour, Syria");
          return route.fulfill({ json: { suggestions: [{ id: "yafour-place", name: "Yafour", address: "Syria" }] } });
        }
        assert.equal(body.action, "details");
        return route.fulfill({ json: { location: { latitude: 33.5152461, longitude: 36.0985559 } } });
      });
    }
    await page.goto(origin);
    await page.getByRole("button", { name: "Site plan" }).waitFor();
    await page.setViewportSize({ width: 280, height: 480 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (dashboard === "/broker") await page.screenshot({ path: join(tmpdir(), "mapivu-map-280.png") });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.getByRole("button", { name: "Site plan" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Place" }).getAttribute("aria-pressed"), "true");
    assert.equal(await page.getByRole("button", { name: "Esri" }).count(), 0);
    assert.equal(await page.getByText("Overlay controller").count(), 0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `Map has ${overflow}px horizontal overflow at 320px`);
    await page.waitForTimeout(1500);
    const mapLayer = await page.evaluate(() => ({
      selected: [...document.querySelectorAll("button[aria-pressed='true']")].find((button) => button.textContent?.trim() === "Google") ? "Google" : "Street",
      loadedTiles: [...document.querySelectorAll(".leaflet-tile")].filter((tile) => tile instanceof HTMLImageElement && tile.complete && tile.naturalWidth > 0).length,
    }));
    console.log(`${dashboard}: ${mapLayer.selected}, ${mapLayer.loadedTiles} loaded tiles`);
    if (dashboard === "/admin") assert.equal(mapLayer.selected, "Street", "Google failure should fall back to Street");
    if (dashboard === "/broker") await page.screenshot({ path: join(tmpdir(), "mapivu-map-mobile.png") });
    await page.getByRole("searchbox", { name: "Search a place" }).focus();
    await page.getByRole("button", { name: "Yafour" }).waitFor();
    if (dashboard === "/broker") {
      await page.getByRole("button", { name: "Yafour" }).click();
      await page.waitForFunction(() => document.querySelector('input[aria-label="Search a place"]')?.value === "Yafour");
    }
    await page.getByRole("button", { name: "Site plan" }).click();
    assert.equal(await page.getByRole("searchbox", { name: "Property number" }).getAttribute("placeholder"), "Property number");
    const data = await (await context.request.get(`${origin}/api/map/data/parcels_wgs84.geojson`)).json();
    const number = data.features.find((feature) => feature.properties.number)?.properties.number;
    assert.ok(number);
    await page.getByRole("searchbox", { name: "Property number" }).fill(number);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const choices = page.locator("ul").filter({ has: page.getByText(number, { exact: true }) }).locator("button");
    if (await choices.count()) await choices.first().click();
    const closeDetails = page.getByRole("button", { name: "Close property details" });
    await closeDetails.waitFor();
    assert.doesNotMatch(await closeDetails.locator("..").innerText(), /\bparcel\b/i);
    if (dashboard === "/broker") await page.screenshot({ path: join(tmpdir(), "mapivu-map-selected-mobile.png") });
    for (const name of ["Zoom in", "Zoom out", "See whole map", "Show properties"]) {
      assert.equal(await page.getByRole("button", { name }).count(), 0, `${name} remains visible with parcel details`);
    }
    if (dashboard === "/admin") {
      await context.request.post(`${origin}/api/locale`, { data: { locale: "ar" } });
      await page.reload();
      await page.getByRole("button", { name: "مخطط" }).click();
      await page.getByRole("searchbox", { name: "رقم العقار" }).fill(number);
      await page.getByRole("button", { name: "بحث", exact: true }).click();
      const arabicChoices = page.locator("ul").filter({ has: page.getByText(number, { exact: true }) }).locator("button");
      if (await arabicChoices.count()) await arabicChoices.first().click();
      const arabicPanel = page.getByRole("button", { name: "إغلاق تفاصيل العقار" }).locator("..");
      await arabicPanel.waitFor();
      assert.doesNotMatch(await arabicPanel.innerText(), /مقسم|المقاسم/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await context.close();
    console.log(`${dashboard}: language, responsive layout, and map controls passed`);
  }
} finally {
  await browser.close();
}
