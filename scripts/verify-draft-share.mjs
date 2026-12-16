import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = "http://localhost:3000";
const email = "broker.alpha@mapviu.test";
const password = readFileSync("TEST_ACCOUNTS.local.md", "utf8").split("\n")
  .find(row => row.includes(email)).split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  await page.context().addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  await page.goto(origin + "/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.locator("form button").last().click();
  await page.waitForURL("**/broker");
  const title = "Draft share " + Date.now();
  const response = await page.request.post(origin + "/api/broker/listings", { data: {
    title, offerType: "sale", propertyType: "land", salePrice: 100000, saleCurrency: "SYP",
    areaSquareMeters: 350, landUse: "Residential", governorate: "Damascus", city: "Damascus",
    neighborhood: "Mazzeh", contactName: "Test Broker", contactPhone: "+963000000000",
  } });
  assert.ok(response.ok(), String(response.status()));
  const { id } = await response.json();
  const open = async (label) => {
    await page.goto(origin + "/broker/listings?publication=draft");
    await page.getByRole("button", { name: label + ": " + title }).click();
  };
  await open("Share listing");
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Add at least one photo before sharing.").waitFor();
  const photo = await sharp({ create: { width: 120, height: 120, channels: 3, background: "#30776d" } }).png().toBuffer();
  const api = origin + "/api/broker/listings/" + id;
  const upload = await page.request.post(api + "/images", {
    multipart: { file: { name: "test.png", mimeType: "image/png", buffer: photo } },
  });
  assert.ok(upload.ok(), String(upload.status()));
  await open("Publish and share");
  await dialog.getByText("Publishing enables client links. It does not make the listing public.").waitFor();
  await dialog.getByLabel("Show price").uncheck();
  await page.getByRole("button", { name: "Publish and create link" }).click();
  const url = await page.getByLabel("Client link").inputValue();
  const visitor = await browser.newPage();
  await visitor.goto(url);
  await visitor.getByText(title, { exact: true }).waitFor({ timeout: 10000 });
  assert.equal(await visitor.locator(".shared-intro-price").count(), 0);
  const [link] = await (await page.request.get(api + "/shares")).json();
  assert.ok((await page.request.delete(api + "/shares/" + link.id)).ok());
  console.log("Draft photo check, publish, share, client view and revoke passed.");
} finally {
  await browser.close();
}
