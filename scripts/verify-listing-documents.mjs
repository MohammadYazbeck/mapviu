import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const row = readFileSync("TEST_ACCOUNTS.local.md", "utf8").split("\n")
  .find((line) => line.includes("broker.alpha@mapviu.test"));
if (!row) throw new Error("Seed local test accounts first.");
const password = row.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });

try {
  const broker = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await broker.addCookies([{ name: "mapviu_locale", value: "en", url: "http://localhost:3000" }]);
  const page = await broker.newPage();
  await page.goto("http://localhost:3000/sign-in");
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");
  await page.goto("http://localhost:3000/broker/listings/new");
  const step = name => page.getByRole("navigation", { name: "Listing steps" }).getByRole("button", { name }).click();
  await page.getByLabel("Name", { exact: true }).first().fill(`Document test ${Date.now()}`);
  await page.locator(".listing-types label").filter({ hasText: "Land" }).click();
  await step("Pricing & area");
  await page.getByLabel("Sale price").fill("50000");
  await page.getByLabel("Area (m2)").fill("400");
  await step("Location");
  await page.getByLabel("Governorate").fill("Damascus");
  await page.getByLabel("City or town").fill("Damascus");
  await page.getByLabel("Neighborhood").fill("Mazzeh");
  await step("Details & media");
  await page.getByLabel("Current or intended land use").fill("Residential");
  await page.getByLabel("Notes (optional)").fill("Listing with one private document.");
  await step("Review");
  await page.locator('input[name="contactName"]').fill("Test Broker");
  await page.getByLabel("Phone", { exact: true }).fill("+963000000000");
  await step("Details & media");
  await page.getByLabel("Document name").fill("Title deed");
  await page.getByLabel("File (PDF or image)").setInputFiles({
    name: "deed.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj\nendobj\n%%EOF"),
  });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByText("Title deed").waitFor();
  await page.getByRole("button", { name: "Save as draft" }).click();
  await page.waitForURL((url) => /^\/broker\/listings\/[0-9a-f-]{36}$/.test(url.pathname));
  await page.getByRole("heading", { name: "Status", exact: true }).waitFor();
  await step("Details & media");
  await page.getByRole("heading", { name: /Private documents/ }).waitFor({ timeout: 10000 }).catch(async (error) => {
    console.log(page.url(), (await page.locator("body").innerText()).slice(0, 1200));
    throw error;
  });
  await page.getByText("Title deed").waitFor();
  const download = page.getByRole("link", { name: "Download Title deed" });
  const href = await download.getAttribute("href");
  assert(href);
  const response = await broker.request.get(`http://localhost:3000${href}`);
  assert.equal(response.status(), 200);
  assert.equal(response.headers()["content-type"], "application/pdf");
  assert.match(response.headers()["content-disposition"], /^attachment;/);
  const visitor = await browser.newContext();
  assert.equal((await visitor.request.get(`http://localhost:3000${href}`)).status(), 401);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.getByRole("heading", { name: /Private documents/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "data/listing-documents-mobile.png" });
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: "data/listing-documents-desktop.png" });
  console.log("Queued document, private download, and responsive broker UI passed.");
} finally {
  await browser.close();
}
