import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import axe from "axe-core";

const origin = "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerLine = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = brokerLine?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password, "Seed local test accounts first.");

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");
  const overviewShare = page.getByRole("button", { name: /^Share listing:/ }).first();
  await overviewShare.click();
  await page.getByRole("dialog", { name: "Share listing" }).waitFor();
  await page.getByRole("dialog", { name: "Share listing" }).getByRole("button", { name: "Close" }).click();
  await page.goto(`${origin}/broker/listings`);
  await page.locator("main ul.border-y > li").first().waitFor();
  await page.screenshot({ path: "data/quick-share-list-mobile.png", fullPage: true });

  const rows = page.locator("main ul.border-y > li");
  const published = rows.filter({ hasText: "Published" }).filter({ has: page.locator("img") }).first();
  assert.ok(await published.count(), "Expected a published listing with a photo");
  const share = published.getByRole("button", { name: /^Share listing:/ });
  await share.click();
  const dialog = page.getByRole("dialog", { name: "Share listing" });
  await dialog.waitFor();
  await page.screenshot({ path: "data/quick-share-dialog-mobile.png" });
  assert.equal(await page.locator("html").getAttribute("dir"), "ltr");
  assert.ok((await dialog.boundingBox()).width <= 390);
  await page.addScriptTag({ content: axe.source });
  const audit = await page.evaluate(async () => window.axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  }));
  assert.deepEqual(audit.violations.map((violation) => violation.id), []);
  await dialog.getByLabel("Expires after").selectOption("24");
  await dialog.getByLabel("Show price").uncheck();
  await dialog.getByRole("button", { name: "Create link" }).click();
  await dialog.getByLabel("Client link").waitFor();
  const url = await dialog.getByLabel("Client link").inputValue();
  assert.match(url, /^http:\/\/localhost:3000\/s\/[\w-]+$/);
  const listingId = (await published.locator("a.group").getAttribute("href")).split("/").at(-1);
  const response = await context.request.get(`${origin}/api/broker/listings/${listingId}/shares`);
  assert.equal(response.status(), 200);
  const links = await response.json();
  assert.equal(links[0].showPrice, false);
  assert.equal(links[0].showContact, true);
  assert.equal(links[0].expiresAt > new Date().toISOString(), true);
  await dialog.getByRole("button", { name: "Close" }).click();
  assert.equal(await dialog.count(), 0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await share.click();
  await dialog.waitFor();
  assert.ok((await dialog.boundingBox()).width <= 450);
  await page.keyboard.press("Escape");
  assert.equal(await dialog.count(), 0);
  assert.ok((await share.boundingBox()).width > 0);
  const revoke = await context.request.delete(`${origin}/api/broker/listings/${listingId}/shares/${links[0].id}`);
  assert.equal(revoke.status(), 204);
  console.log("Quick sharing passed on overview and listings, mobile and desktop.");
} finally {
  await browser.close();
}
