import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const account = readFileSync("TEST_ACCOUNTS.local.md", "utf8")
  .split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = account?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password);

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
let addedCover = false;
let addedProfile = false;
try {
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(`${origin}/broker`);
  const initialCover = (await context.request.get(`${origin}/api/broker/profile/cover`)).status();
  const initialProfile = (await context.request.get(`${origin}/api/broker/profile/photo`)).status();
  await page.goto(`${origin}/broker/profile`);

  for (const [width, height] of [[320, 568], [375, 667], [768, 600], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `Profile overflow at ${width}x${height}: ${overflow}px`);
  }
  await page.setViewportSize({ width: 375, height: 667 });

  if (initialCover === 404) {
    const cover = await sharp({ create: { width: 1200, height: 400, channels: 3, background: "#30776d" } }).png().toBuffer();
    const coverSection = page.locator('section[aria-label="Cover photo"]');
    await coverSection.locator('input[type="file"]').setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: cover });
    await coverSection.getByText("Cover photo updated").waitFor();
    addedCover = true;
    assert.equal((await context.request.get(`${origin}/api/broker/profile/cover`)).status(), 200);
    await page.screenshot({ path: join(tmpdir(), "mapivu-broker-cover-mobile.png") });
  }

  if (initialProfile === 404) {
    const portrait = await sharp({ create: { width: 120, height: 120, channels: 3, background: "#ff5b04" } }).png().toBuffer();
    const profileSection = page.locator('section[aria-label="Profile photo"]');
    await profileSection.locator('input[type="file"]').setInputFiles({ name: "portrait.png", mimeType: "image/png", buffer: portrait });
    await profileSection.getByText("Profile photo updated").waitFor();
    addedProfile = true;
    const avatar = page.locator('nav.mobile-app-nav a[href="/broker/profile"] img');
    await avatar.waitFor();
    assert.ok(await avatar.evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0));
  }
  console.log("Broker cover and mobile account avatar verified.");
} finally {
  if (addedCover) await context.request.delete(`${origin}/api/broker/profile/cover`);
  if (addedProfile) await context.request.delete(`${origin}/api/broker/profile/photo`);
  await context.close();
  await browser.close();
}
