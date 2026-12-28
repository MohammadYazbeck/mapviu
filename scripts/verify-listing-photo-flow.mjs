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
  let documents = 0;
  const listing = { id: "photo-flow-test", version: 1, status: "available",
    publicationState: "draft", offerType: "sale", updatedAt: new Date().toISOString() };
  await page.route("**/api/broker/listings", (route) => {
    assert.equal(route.request().method(), "POST");
    const body = route.request().postDataJSON();
    assert.equal(body.saveAsDraft, true);
    assert.equal(body.salePrice, null);
    assert.equal(body.areaSquareMeters, null);
    created++;
    return route.fulfill({ status: 201, json: listing });
  });
  await page.route("**/api/broker/listings/photo-flow-test", (route) => {
    assert.equal(route.request().method(), "PATCH");
    assert.equal(route.request().postDataJSON().expectedVersion, 1 + updated);
    updated++;
    return route.fulfill({ json: { ...listing, version: 1 + updated } });
  });
  await page.route("**/api/broker/listings/photo-flow-test/images", (route) => {
    assert.equal(route.request().method(), "POST");
    assert.match(route.request().headers()["content-type"] ?? "", /multipart\/form-data/);
    uploads++;
    return route.fulfill(uploads === 1
      ? { status: 502, json: { error: "Temporary upload failure" } }
      : { status: 201, json: { id: "uploaded-photo", position: 0 } });
  });
  await page.route("**/api/broker/listings/photo-flow-test/documents", route => {
    documents++;
    assert.match(route.request().headers()["content-type"], /multipart\/form-data/);
    return route.fulfill({ status: 201, json: { id: "private-document" } });
  });

  await page.goto(`${origin}/broker/listings/new`);
  const editor = page.locator("form.listing-flow:visible");
  const step = name => editor.getByRole("navigation", { name: "Listing steps" }).getByRole("button", { name }).click();
  await step("Details & media");
  const image = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#30776d" } }).png().toBuffer();
  const photoInput = editor.locator('input[accept="image/jpeg,image/png,image/webp"][multiple]');
  await photoInput.setInputFiles({ name: "property.png", mimeType: "image/png", buffer: image });
  await editor.getByText("property.png").waitFor();
  assert.equal(await editor.locator('img[src^="blob:"]').count(), 1);
  await page.getByRole("button", { name: "Remove property.png" }).click();
  assert.equal(await editor.getByText("property.png").count(), 0);
  await photoInput.setInputFiles({ name: "property.png", mimeType: "image/png", buffer: image });
  await editor.getByText("property.png").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(tmpdir(), "mapivu-new-listing-photos-mobile.png") });

  await step("Basics");
  await editor.locator('[name="title"]').fill("Photo flow test");
  await page.getByRole("alert").filter({ hasText: "Temporary upload failure" }).waitFor({ timeout: 8000 });
  assert.equal(created, 1);
  assert.equal(uploads, 1);
  assert.equal(await editor.getByText("property.png").count(), 1);
  await editor.locator(".listing-types label").filter({ hasText: "Land" }).click();
  await step("Pricing & area");
  await editor.locator('[name="salePrice"]').fill("100000");
  await editor.locator('[name="areaSquareMeters"]').fill("250");
  await step("Location");
  await editor.locator('[name="governorate"]').fill("Damascus");
  await editor.locator('[name="city"]').fill("Damascus");
  await editor.locator('[name="neighborhood"]').fill("Yafour");
  await step("Details & media");
  await editor.locator('[name="landUse"]').fill("Residential");
  await editor.locator('textarea[name="description"]').fill("A listing used only for the photo flow test.");
  await editor.getByRole("button", { name: "Continue" }).click();
  await editor.locator(".listing-preview").getByText("Photo flow test", { exact: true }).waitFor({ timeout: 3000 });
  await editor.locator('[name="contactName"]').fill("Test Broker");
  await editor.locator('[name="contactPhone"]').fill("+963111111111");
  await editor.getByText("Draft saved", { exact: true }).waitFor({ timeout: 8000 });
  await step("Details & media");
  await editor.getByLabel("Document name").fill("Private deed");
  await editor.getByLabel("File (PDF or image)").setInputFiles({
    name: "deed.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF"),
  });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await editor.getByText("Draft saved", { exact: true }).waitFor({ timeout: 8000 });
  assert.equal(documents, 1);
  const saves = updated;
  assert.ok(saves >= 1);
  await Promise.all([
    page.waitForResponse(response => response.request().method() === "PATCH" && response.url().endsWith("/photo-flow-test")),
    page.getByRole("button", { name: "Save as draft" }).click(),
  ]);
  assert.equal(created, 1);
  assert.equal(updated, saves + 1);
  assert.equal(uploads, 2);
  assert.equal(documents, 1);
  await context.close();
  console.log("New-listing photo queue, retry, and single creation verified.");
} finally {
  await browser.close();
}
