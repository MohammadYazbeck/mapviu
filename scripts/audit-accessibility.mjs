import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import axe from "axe-core";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const document = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const account = document.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
if (!account) throw new Error("Seed local test accounts first.");
const password = account.split("|")[3].trim().replaceAll("`", "");
const adminPassword = document.match(/- Password: `([^`]+)`/)?.[1];
if (!adminPassword) throw new Error("Seed the local admin account first.");

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const failures = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await context.newPage();

  async function audit(target, label, path) {
    await target.goto(`${origin}${path}`);
    await target.getByRole("main").waitFor();
    await target.addScriptTag({ content: axe.source });
    const result = await target.evaluate(async () => window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    }));
    for (const violation of result.violations) {
      failures.push(`${label}: ${violation.id} (${violation.impact}) ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
    }
    console.log(`${label}: ${result.violations.length} violations`);
  }

  await audit(page, "landing", "/");
  await audit(page, "sign-in", "/sign-in");
  await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");
  await audit(page, "broker", "/broker");
  await audit(page, "broker profile", "/broker/profile");
  assert.ok(await page.getByRole("button", { name: "Upload photo" }).isVisible());
  await page.screenshot({ path: "data/broker-profile-photo-mobile.png" });
  await audit(page, "listing form", "/broker/listings/new");
  assert.equal(await page.locator('input[name="title"]').evaluate((input) => input.labels?.[0]?.textContent?.trim()), "Name");
  await page.getByTitle("Review", {exact:true}).click();
  await page.locator('[data-step="4"] summary').click();
  await page.getByLabel("Owner name (optional)").fill("Example Owner");
  await page.getByLabel("Owner phone (optional)").fill("+963111111111");
  await page.screenshot({ path: "data/listing-owner-form-mobile.png", fullPage: true });
  await page.getByTitle("Basics", {exact:true}).click();
  await page.locator("label:has(input[name=offerType][value=share])").click();
  await page.getByTitle("Pricing & area", {exact:true}).click();
  assert.equal(await page.getByLabel("Share price").count(), 1);
  assert.equal(await page.getByLabel("Rent price").count(), 0);
  await page.getByLabel("Area (m2)").fill("2500");
  assert.equal(await page.getByLabel("Area (donums)").inputValue(), "2.5");
  await page.getByLabel("Area (donums)").fill("1.25");
  assert.equal(await page.getByLabel("Area (m2)").inputValue(), "1250");
  await page.getByTitle("Location", {exact:true}).click();
  await page.locator(".leaflet-container").waitFor();
  assert.equal(await page.getByLabel("Latitude").count(), 0);
  assert.equal(await page.getByLabel("Longitude").count(), 0);
  await page.locator(".leaflet-container").click({ position: { x: 160, y: 130 } });
  assert.equal(await page.locator(".property-pin-dot").count(), 0);
  await page.getByRole("button", { name: "Add pin" }).click();
  await page.getByRole("button", { name: "Cancel placement", pressed: true }).waitFor();
  // Avoid the tile loader in the center and the search and pin controls.
  await page.locator(".leaflet-container").click({ position: { x: 24, y: 78 } });
  await page.locator(".property-pin-dot").waitFor();
  await page.addScriptTag({ content: axe.source });
  const pinResult = await page.evaluate(async () => window.axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  }));
  for (const violation of pinResult.violations) {
    failures.push(`pin form: ${violation.id} (${violation.impact}) ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
  }
  console.log(`pin form: ${pinResult.violations.length} violations`);
  await audit(page, "listings", "/broker/listings");
  await page.getByRole("button", { name: "Filter listings" }).click();
  const filterResult = await page.evaluate(async () => window.axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  }));
  for (const violation of filterResult.violations) {
    failures.push(`listing filter: ${violation.id} (${violation.impact}) ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
  }
  console.log(`listing filter: ${filterResult.violations.length} violations`);
  await page.getByRole("button", { name: "Close" }).click();

  await context.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  await audit(page, "Arabic dashboard", "/broker");
  await audit(page, "Arabic broker profile", "/broker/profile");
  await audit(page, "Arabic listing form", "/broker/listings/new");
  assert.equal(await page.getByLabel("اسم المالك (اختياري)").count(), 1);
  assert.equal(await page.getByLabel("هاتف المالك (اختياري)").count(), 1);
  await page.locator(".listing-steps button").nth(1).click();
  await page.getByLabel("المساحة (دونم)").fill("2");
  assert.equal(await page.locator('input[name="areaSquareMeters"]').inputValue(), "2000");
  await page.locator(".listing-steps button").nth(2).click();
  await page.getByRole("button", { name: "إضافة دبوس" }).click();
  await page.locator(".leaflet-container").click({ position: { x: 24, y: 78 } });
  await page.locator(".property-pin-dot").waitFor();
  await page.screenshot({ path: "data/pin-form-ar-mobile.png", fullPage: true });

  const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await adminContext.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`${origin}/sign-in`);
  await adminPage.getByLabel("Email").fill("admin@mapviu.test");
  await adminPage.getByLabel("Password").fill(adminPassword);
  await adminPage.getByRole("button", { name: "Sign in" }).last().click();
  await adminPage.waitForURL("**/admin");
  await audit(adminPage, "admin", "/admin");
  await adminContext.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  await audit(adminPage, "Arabic admin", "/admin");
  assert.deepEqual(failures, [], failures.join("\n"));
} finally {
  await browser.close();
}
