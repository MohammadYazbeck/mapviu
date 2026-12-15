import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const account = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = account?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password);

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const brokerContext = await browser.newContext();
  await brokerContext.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const broker = await brokerContext.newPage();
  await broker.goto(`${origin}/sign-in`);
  await broker.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await broker.getByLabel("Password").fill(password);
  await broker.getByRole("button", { name: "Sign in" }).last().click();
  await broker.waitForURL(`${origin}/broker`);
  const listings = await broker.evaluate(async () => (await fetch("/api/broker/listings")).json());
  let token;
  for (const listing of listings.items) {
    const shares = await broker.evaluate(async (id) => (await fetch(`/api/broker/listings/${id}/shares`)).json(), listing.id);
    token = shares.find((share) => !share.unavailable && share.showPrice)?.token;
    if (token) break;
  }
  assert.ok(token, "An active price-visible share link is required for this check.");
  await brokerContext.close();

  const publicContext = await browser.newContext();
  const page = await publicContext.newPage();
  for (const [locale, width] of [["en", 320], ["en", 390], ["en", 1280], ["ar", 320], ["ar", 390], ["ar", 1280]]) {
    await publicContext.addCookies([{ name: "mapviu_locale", value: locale, url: origin }]);
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${origin}/s/${token}`);
    const price = page.locator(".shared-intro-price");
    const title = page.locator(".shared-property-title");
    const details = page.getByRole("heading", { name: locale === "ar" ? "تفاصيل العقار" : "Property details" });
    assert.equal(await price.count(), 1);
    const [priceBox, titleBox, detailsBox] = await Promise.all([price.boundingBox(), title.boundingBox(), details.boundingBox()]);
    assert.ok(priceBox && titleBox && detailsBox);
    assert.ok(priceBox.y < detailsBox.y, `Price must appear before details at ${locale} ${width}px`);
    assert.equal(await page.locator(".shared-highlights dt").filter({ hasText: locale === "ar" ? "المساحة" : "Area" }).count(), 0);
    assert.equal(await page.locator("#details-heading + dl dt").filter({ hasText: locale === "ar" ? "المساحة" : "Area" }).count(), 1);
    assert.equal(await page.locator("#details-heading + dl").evaluate((element) => getComputedStyle(element).borderTopWidth), "0px");
    assert.equal(await page.locator(".shared-offer-tag").count(), 1);
    assert.equal(await page.locator(".shared-meta-status").count(), 1);
    const directions = page.getByRole("link", { name: locale === "ar" ? "الاتجاهات" : "Directions" });
    const map = page.locator(".leaflet-container").last();
    await map.waitFor();
    const [directionsBox, mapBox] = await Promise.all([directions.boundingBox(), map.boundingBox()]);
    assert.ok(directionsBox && mapBox);
    const notes = page.locator("#notes-heading");
    if (await notes.count()) {
      assert.equal(await notes.innerText(), locale === "ar" ? "ملاحظات" : "Notes");
      const notesBox = await notes.boundingBox();
      assert.ok(notesBox.y > detailsBox.y && notesBox.y < mapBox.y);
    }
    assert.ok(directionsBox.x >= mapBox.x && directionsBox.x + directionsBox.width <= mapBox.x + mapBox.width);
    assert.ok(directionsBox.y >= mapBox.y && directionsBox.y + directionsBox.height <= mapBox.y + mapBox.height);
    if (width < 800) assert.ok(priceBox.y >= titleBox.y, `Mobile price must follow title at ${width}px`);
    else assert.ok(locale === "ar" ? priceBox.x + priceBox.width <= titleBox.x : priceBox.x >= titleBox.x + titleBox.width,
      "Desktop price must sit beside title");
    await page.locator(".shared-intro").screenshot({ path: `data/shared-intro-${locale}-${width}.png` });
    const panel = page.locator(".shared-contact-panel");
    if (await panel.count()) {
      const call = panel.locator('.shared-contact-actions a[href^="tel:"]');
      if (await call.count()) {
        const number = panel.locator('bdi[dir="ltr"]');
        assert.equal(await call.getAttribute("href"), `tel:${await number.innerText()}`);
        assert.equal(await number.evaluate(el => getComputedStyle(el).direction), "ltr");
        const floating = panel.locator(".shared-floating-call");
        assert.equal(await floating.isVisible(), false);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await floating.waitFor({ state: "visible", timeout: 5000 });
        assert.equal(await floating.getAttribute("href"), await call.getAttribute("href"));
        await floating.click({ trial: true });
        const button = await floating.boundingBox();
        const edge = locale === "en" ? width - button.x - button.width : button.x;
        assert.ok(Math.abs(edge - 16) <= 1, `Wrong call button side at ${locale} ${width}px`);
        assert.ok(button.x >= directionsBox.x + directionsBox.width ||
          button.x + button.width <= directionsBox.x, "Call button can cover Directions");
        await page.evaluate(() => window.scrollTo(0, 0));
        await floating.waitFor({ state: "hidden", timeout: 5000 });
      }
      const box = await panel.boundingBox();
      const gallery = await page.locator(".shared-gallery").boundingBox();
      assert.ok(box && gallery && box.y + box.height <= gallery.y, "Broker contact must precede photos");
      await panel.screenshot({ path: `data/shared-contact-${locale}-${width}.png` });
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Horizontal overflow at ${locale} ${width}px`);
    if (locale === "en" && width === 390) {
      await price.evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 240));
      await page.screenshot({ path: "data/shared-price-mobile-review.png" });
      await directions.evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 320));
      await page.screenshot({ path: "data/shared-map-controls-review.png" });
    }
  }
  await publicContext.close();
  console.log("Shared price placement verified on mobile, desktop, and Arabic RTL.");
} finally {
  await browser.close();
}
