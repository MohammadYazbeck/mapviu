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
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(`${origin}/broker`);

  let created = 0;
  let updated = 0;
  let uploads = 0;
  const listing = { id: "photo-flow-test", version: 1, status: "available",
    publicationState: "draft", offerType: "sale", updatedAt: new Date().toISOString() };
  await page.route("**/api/broker/listings", (route) => {
    assert.equal(route.request().method(), "POST");
    created++;
    return route.fulfill({ status: 201, json: listing });
  });
  await page.route("**/api/broker/listings/photo-flow-test", (route) => {
    assert.equal(route.request().method(), "PATCH");
    updated++;
    return route.fulfill({ json: { ...listing, version: 2 } });
  });
  await page.route("**/api/broker/listings/photo-flow-test/images", (route) => {
    assert.equal(route.request().method(), "POST");
    assert.match(route.request().headers()["content-type"] ?? "", /multipart\/form-data/);
    uploads++;
    return route.fulfill(uploads === 1
      ? { status: 502, json: { error: "Temporary upload failure" } }
      : { status: 201, json: { id: "uploaded-photo", position: 0 } });
  });

  await page.goto(`${origin}/broker/listings/new`);
  const image = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#30776d" } }).png().toBuffer();
  const photoInput = page.locator('input[accept="image/jpeg,image/png,image/webp"][multiple]');
  await photoInput.setInputFiles({ name: "property.png", mimeType: "image/png", buffer: image });
  await page.getByText("property.png").waitFor();
  assert.equal(await page.locator('img[src^="blob:"]').count(), 1);
  await page.getByRole("button", { name: "Remove property.png" }).click();
  assert.equal(await page.getByText("property.png").count(), 0);
  await photoInput.setInputFiles({ name: "property.png", mimeType: "image/png", buffer: image });
  await page.getByText("property.png").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(tmpdir(), "mapivu-new-listing-photos-mobile.png") });

  await page.locator('[name="title"]').fill("Photo flow test");
  await page.locator('[name="propertyType"]').selectOption("land");
  await page.locator('[name="salePrice"]').fill("100000");
  await page.locator('[name="areaSquareMeters"]').fill("250");
  await page.locator('[name="landUse"]').fill("Residential");
  await page.locator('[name="governorate"]').fill("Damascus");
  await page.locator('[name="city"]').fill("Damascus");
  await page.locator('[name="neighborhood"]').fill("Yafour");
  await page.locator('textarea[name="description"]').fill("A listing used only for the photo flow test.");
  await page.locator('[name="contactName"]').fill("Test Broker");
  await page.locator('[name="contactPhone"]').fill("+963111111111");
  await page.getByRole("button", { name: "Create listing" }).click();
  await page.getByRole("alert").filter({ hasText: "Listing saved, but some photos did not upload" }).waitFor();
  assert.equal(created, 1);
  assert.equal(uploads, 1);
  assert.equal(await page.getByText("property.png").count(), 1);

  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(`${origin}/broker/listings/photo-flow-test`);
  assert.equal(created, 1);
  assert.equal(updated, 1);
  assert.equal(uploads, 2);
  await context.close();
  console.log("New-listing photo queue, retry, and single creation verified.");
} finally {
  await browser.close();
}
