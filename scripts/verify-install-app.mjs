import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerLine = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = brokerLine?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password);

const manifestResponse = await fetch(`${origin}/manifest.webmanifest`);
assert.equal(manifestResponse.status, 200);
const manifest = await manifestResponse.json();
assert.equal(manifest.start_url, "/broker");
assert.equal(manifest.scope, "/");
assert.equal(manifest.display, "standalone");
for (const size of [192, 512]) {
  const icon = manifest.icons.find((item) => item.sizes === `${size}x${size}`);
  assert.ok(icon);
  const response = await fetch(`${origin}${icon.src}`);
  assert.equal(response.status, 200);
  const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  assert.equal(metadata.width, size);
  assert.equal(metadata.height, size);
}

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  async function signIn(context) {
    const page = await context.newPage();
    await page.goto(`${origin}/sign-in`);
    assert.equal(await page.locator(".install-app-dialog[open]").count(), 0);
    await page.locator('input[name="email"]').fill("broker.alpha@mapviu.test");
    await page.locator('input[name="password"]').fill(password);
    await page.locator("form button").last().click();
    await page.waitForURL(`${origin}/broker`);
    return page;
  }

  const android = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await android.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await signIn(android);
  await page.locator(".install-app-dialog[open]").waitFor();
  await page.locator(".install-app-dialog button[title='Close']").click();
  assert.equal(await page.evaluate(() => localStorage.getItem("mapivu-install-offer-seen-v1")), "1");
  await page.reload();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator(".install-app-dialog[open]").count(), 0);
  await page.goto(`${origin}/broker/profile`);
  await page.locator(".install-app-settings-button").click();
  assert.ok(await page.locator(".install-app-dialog[open]").isVisible());

  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    event.prompt = async () => { window.__installPromptCalled = true; return { outcome: "accepted" }; };
    window.dispatchEvent(event);
  });
  await page.locator(".install-app-dialog").getByRole("button", { name: "Install app" }).click();
  assert.equal(await page.evaluate(() => window.__installPromptCalled), true);
  assert.equal(await page.locator(".install-app-dialog[open]").count(), 0);
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(await page.locator(".install-app-settings-button").count(), 0);
  await android.close();

  const ios = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  await ios.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  const iosPage = await signIn(ios);
  await iosPage.locator(".install-app-dialog[open]").waitFor();
  assert.ok(await iosPage.locator(".install-app-instructions").isVisible());
  assert.ok((await iosPage.locator(".install-app-instructions").innerText()).includes("مشاركة"));
  await ios.close();
  console.log("MAPIVU install manifest and broker mobile flows verified.");
} finally {
  await browser.close();
}
