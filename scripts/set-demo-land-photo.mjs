import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const account = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const password = account?.split("|")[3]?.trim().replaceAll("`", "");
assert.ok(password, "Seed local test accounts first.");

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
try {
  const context = await browser.newContext();
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");

  const listingsResponse = await context.request.get(`${origin}/api/broker/listings`);
  assert.ok(listingsResponse.ok());
  const listings = await listingsResponse.json();
  const matches = listings.items.filter((item) => item.title === "Local workflow 1794391897152");
  assert.equal(matches.length, 1, "Expected exactly one local workflow demo listing.");
  assert.equal(matches[0].propertyType, "land");
  const listingId = matches[0].id;
  const imageUrl = `${origin}/api/broker/listings/${listingId}/images`;
  const imageListResponse = await context.request.get(imageUrl);
  assert.ok(imageListResponse.ok());
  const existing = await imageListResponse.json();
  assert.equal(existing.length, 1, "Expected one existing demo placeholder photo.");

  const oldPhoto = await context.request.get(`${imageUrl}/${existing[0].id}`);
  assert.ok(oldPhoto.ok());
  const oldBytes = await oldPhoto.body();
  const expected = await sharp(readFileSync("data/demo-residential-land.png"))
    .rotate().resize({ width: 2200, height: 2200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  if (oldBytes.equals(expected)) {
    console.log("Demo listing already has the illustrative land photo.");
  } else {
    const stats = await sharp(oldBytes).stats();
    assert.ok(stats.channels.every((channel) => channel.stdev < 1), "Existing photo is not the solid-color demo placeholder.");

    const upload = await context.request.post(imageUrl, { multipart: { file: {
      name: "demo-residential-land.png",
      mimeType: "image/png",
      buffer: readFileSync("data/demo-residential-land.png"),
    } } });
    assert.equal(upload.status(), 201, await upload.text());
    const newImage = await upload.json();
    const removal = await context.request.delete(`${imageUrl}/${existing[0].id}`);
    assert.ok(removal.ok(), await removal.text());
    const finalImages = await (await context.request.get(imageUrl)).json();
    assert.deepEqual(finalImages.map((image) => image.id), [newImage.id]);
    console.log(`Updated demo listing ${listingId} with one illustrative land photo.`);
  }
  await context.close();
} finally {
  await browser.close();
}
