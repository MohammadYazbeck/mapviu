import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import axe from "axe-core";

const document = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const alpha = document.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
if (!alpha) throw new Error("Seed local test accounts first.");
const password = alpha.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });

try {
  const broker = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await broker.addCookies([{ name: "mapviu_locale", value: "en", url: "http://localhost:3000" }]);
  const page = await broker.newPage();
  await page.goto("http://localhost:3000/sign-in");
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");
  await page.goto("http://localhost:3000/broker/listings/new");
  const step = name => page.getByRole("navigation", { name: "Listing steps" }).getByRole("button", { name }).click();
  const title = `Local workflow ${Date.now()}`;
  await page.getByLabel("Name", { exact: true }).first().fill(title);
  await page.locator(".listing-types label").filter({ hasText: "Land" }).click();
  await page.locator(".listing-segments label").filter({ hasText: "Both" }).click();
  await step("Pricing & area");
  await page.getByLabel("Sale price").fill("100000");
  await page.getByLabel("Rent price").fill("600");
  await page.getByLabel("Rent term").selectOption("3");
  await page.getByLabel("Area (m2)").fill("350");
  await step("Location");
  await page.getByLabel("Governorate").fill("Damascus");
  await page.getByLabel("City or town").fill("Damascus");
  await page.getByLabel("Neighborhood").fill("Mazzeh");
  await page.getByRole("button", { name: "Add pin" }).click();
  await page.locator(".leaflet-container").click({ position: { x: 160, y: 130 } });
  await step("Details & media");
  await page.getByLabel("Current or intended land use").fill("Residential");
  await page.getByText("Additional details (optional)").click();
  await page.getByLabel("Road access").check();
  await page.getByLabel("Frontage (m)").fill("12");
  await page.getByLabel("Notes (optional)").fill("Local browser verification property.");
  await step("Review");
  await page.locator('input[name="contactName"]').fill("Test Broker");
  await page.getByLabel("Phone", { exact: true }).fill("+963000000000");
  await page.getByRole("button", { name: "Save as draft" }).click();
  await page.getByRole("heading", { name: "Status", exact: true }).waitFor();
  await page.waitForURL((url) => /^\/broker\/listings\/[0-9a-f-]{36}$/.test(url.pathname));
  const listingId = new URL(page.url()).pathname.split("/").at(-1);
  assert(listingId);
  assert.equal(await page.getByRole("button", { name: "Create link" }).count(), 0);

  await step("Details & media");
  const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#30776d" } }).png().toBuffer();
  await page.locator('input[type="file"][multiple]').setInputFiles({ name: "verification.png", mimeType: "image/png", buffer: png });
  await page.getByAltText("Listing photo 1").waitFor();
  await step("Review");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Publish listing" }).click();
  await page.getByRole("status").filter({ hasText: "Listing published." }).waitFor();
  await page.getByLabel("Show price").uncheck();
  await page.getByLabel("Show contact").uncheck();
  await page.getByRole("button", { name: "Create link" }).click();
  await page.getByRole("status").filter({ hasText: "Link created." }).waitFor();
  const linksResponse = await broker.request.get(`http://localhost:3000/api/broker/listings/${listingId}/shares`);
  assert.equal(linksResponse.status(), 200);
  const link = (await linksResponse.json())[0];
  assert.equal(link.showPrice, false);
  assert.equal(link.showContact, false);
  assert.equal(link.maxViews, null);

  const visitor = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await visitor.addCookies([{ name: "mapviu_locale", value: "en", url: "http://localhost:3000" }]);
  const shared = await visitor.newPage();
  const url = `http://localhost:3000/s/${link.token}`;
  const head = await visitor.request.head(url);
  assert.equal(head.status(), 204);
  await shared.goto(url);
  await shared.getByRole("heading", { name: title }).waitFor();
  await shared.getByText("Road access").waitFor();
  await shared.getByText("Frontage (m)").waitFor();
  await shared.getByRole("heading", { name: "Property location" }).waitFor();
  await shared.locator(".property-pin-dot").waitFor();
  async function auditSharedPage() {
    await shared.addScriptTag({ content: axe.source });
    const result = await shared.evaluate(async () => window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    }));
    assert.deepEqual(result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`), []);
  }
  await auditSharedPage();
  assert.equal(await shared.getByText("Sale: 100,000 USD").count(), 0);
  assert.equal(await shared.getByText("Test Broker").count(), 0);
  const sharedPhoto = shared.getByRole("img", { name: new RegExp(`^${title},`) });
  await sharedPhoto.waitFor();
  const imageUrl = await sharedPhoto.getAttribute("src");
  assert(imageUrl);
  assert.equal((await visitor.request.get(`http://localhost:3000${imageUrl}`)).status(), 200);
  await shared.screenshot({ path: "data/shared-listing-mobile.png", fullPage: true });
  await shared.getByRole("combobox", { name: "Language" }).selectOption("ar");
  await shared.waitForFunction(() => document.documentElement.dir === "rtl");
  await shared.getByRole("heading", { name: title }).waitFor();
  assert.equal(await shared.locator("html").getAttribute("dir"), "rtl");
  await shared.getByRole("heading", { name: "الوصف" }).waitFor();
  await shared.locator(".property-pin-dot").waitFor();
  await auditSharedPage();
  await shared.screenshot({ path: "data/shared-listing-ar-mobile.png", fullPage: true });
  await shared.goto(url);
  await shared.getByRole("heading", { name: title }).waitFor();
  const visibleResponse = await broker.request.post(`http://localhost:3000/api/broker/listings/${listingId}/shares`, {
    data: { hours: 24, showPrice: true, showContact: true },
  });
  assert.equal(visibleResponse.status(), 201);
  const visibleLink = await visibleResponse.json();
  const visibleUrl = `http://localhost:3000/s/${visibleLink.token}`;
  await shared.goto(visibleUrl);
  assert.equal(await shared.locator("h1").innerText(), "Test Broker");
  assert.equal(await shared.locator("h2").first().innerText(), title);
  await auditSharedPage();
  assert.equal(await shared.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  const brokerPhoto = shared.locator('img[src^="/api/share/broker-photo"]');
  if (await brokerPhoto.count()) {
    const photoUrl = await brokerPhoto.getAttribute("src");
    assert.equal((await visitor.request.get(`http://localhost:3000${photoUrl}`)).status(), 200);
  }
  await shared.screenshot({ path: "data/shared-broker-header-mobile.png", fullPage: true });
  await shared.setViewportSize({ width: 320, height: 700 });
  assert.equal(await shared.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await auditSharedPage();
  await shared.screenshot({ path: "data/shared-broker-header-small.png", fullPage: true });
  await shared.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await shared.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await shared.screenshot({ path: "data/shared-broker-header-desktop.png", fullPage: true });
  await shared.goto(url);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Revoke" }).first().click();
  await page.getByRole("status").filter({ hasText: "Link revoked." }).waitFor();
  assert.equal((await visitor.request.get(`http://localhost:3000${imageUrl}`)).status(), 404);
  console.log("Listing form, photo upload, private share, unlimited visits, visibility, and revocation passed.");
} finally {
  await browser.close();
}
