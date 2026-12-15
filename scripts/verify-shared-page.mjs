import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import axe from "axe-core";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerLine = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = brokerLine?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password, "Seed local test accounts first.");

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");
  const listings = await page.evaluate(async () => (await fetch("/api/broker/listings")).json());
  let link;
  for (const listing of listings.items) {
    const shares = await page.evaluate(async (id) => (await fetch(`/api/broker/listings/${id}/shares`)).json(), listing.id);
    link = shares.find((share) => !share.unavailable);
    if (link) break;
  }
  assert.ok(link, "No active share link in seeded data.");
  const publicContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await publicContext.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const publicPage = await publicContext.newPage();
  for (const width of [320, 375, 390, 430, 1280]) {
    await publicPage.setViewportSize({ width, height: 844 });
    await publicPage.goto(`${origin}/s/${link.token}`);
    await publicPage.getByRole("heading", { level: 1 }).waitFor();
    const photo = publicPage.locator('section[aria-label="Photos"] img').first();
    await photo.evaluate(async (image) => {
      if (image.complete) return;
      await new Promise((resolve) => { image.onload = resolve; image.onerror = resolve; });
    });
    assert.ok(await photo.evaluate((image) => image.naturalWidth > 0), "Shared photo did not load");
    const overflow = await publicPage.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `Shared page overflows by ${overflow}px at ${width}px`);
    if (width < 640) {
      const actionBar = publicPage.locator(".shared-contact-panel");
      assert.ok(await actionBar.isVisible(), `Mobile contact action missing at ${width}px`);
      const box = await actionBar.boundingBox();
      const gallery = await publicPage.locator(".shared-gallery").boundingBox();
      assert.ok(box && gallery && box.y + box.height <= gallery.y, `Contact must precede gallery at ${width}px`);
    }
    if (width === 390) await publicPage.screenshot({ path: "data/app-shared-mobile.png" });
    if (width === 320 || width === 390 || width === 1280) {
      await publicPage.screenshot({ path: `data/shared-${width}.png`, fullPage: true });
    }
    await publicPage.addScriptTag({ content: axe.source });
    const violations = await publicPage.evaluate(async () => (await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    })).violations.map((violation) => violation.id));
    assert.deepEqual(violations, [], `Accessibility violations at ${width}px`);
    await publicPage.getByRole("button", { name: "Open photo gallery" }).click();
    assert.ok(await publicPage.locator(".shared-gallery dialog").evaluate((dialog) => dialog.open));
    if (width === 390) {
      const openViolations = await publicPage.evaluate(async () => (await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      })).violations.map((violation) => violation.id));
      assert.deepEqual(openViolations, [], "Open gallery accessibility violations");
    }
    await publicPage.getByRole("button", { name: "Close" }).click();
    console.log(`Shared listing ${width}px: gallery opens and closes, no overflow`);
  }
  await publicPage.emulateMedia({ reducedMotion: "reduce" });
  await publicPage.goto(`${origin}/s/${link.token}`);
  assert.equal(await publicPage.locator(".gallery-photo").first().evaluate((photo) => getComputedStyle(photo).animationName), "none");
  await publicPage.emulateMedia({ reducedMotion: "no-preference" });
  await publicContext.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  await publicPage.setViewportSize({ width: 320, height: 844 });
  await publicPage.goto(`${origin}/s/${link.token}`);
  assert.ok(await publicPage.evaluate(() => document.documentElement.dir === "rtl"), "Arabic page is not RTL");
  assert.ok(await publicPage.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1), "Arabic page overflows");
  await publicPage.screenshot({ path: "data/shared-ar-320.png", fullPage: true });
  console.log("Shared listing Arabic mobile: RTL and no overflow");
  await publicPage.close();
  await publicContext.close();
  await context.close();
} finally {
  await browser.close();
}
