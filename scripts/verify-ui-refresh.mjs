import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerRow = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const adminPassword = accounts.match(/- Password: `([^`]+)`/);
if (!brokerRow || !adminPassword) throw new Error("Seed local test accounts first.");
const brokerPassword = brokerRow.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const origin = process.argv[2] ?? "http://localhost:3000";

async function inspect(page, path, label, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(`${origin}${path}`);
  await page.locator("h1").first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${label} overflows`);
  await page.screenshot({ path: `data/ui-refresh-${label}.png` });
}

async function signIn(page, email, password) {
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL((url) => url.pathname === "/broker" || url.pathname === "/admin");
}

try {
  const mobile = { width: 390, height: 844 };
  const desktop = { width: 1280, height: 800 };
  const broker = await browser.newContext({ viewport: mobile });
  await broker.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const brokerPage = await broker.newPage();
  await inspect(brokerPage, "/sign-in", "signin-mobile", mobile);
  await signIn(brokerPage, "broker.alpha@mapviu.test", brokerPassword);
  for (const [path, label] of [
    ["/broker", "broker-home-mobile"],
    ["/broker/listings", "broker-listings-mobile"],
    ["/broker/listings/new", "broker-new-mobile"],
    ["/broker/orders", "broker-orders-mobile"],
    ["/broker/profile", "broker-profile-mobile"],
  ]) await inspect(brokerPage, path, label, mobile);
  await inspect(brokerPage, "/broker", "broker-home-desktop", desktop);
  await inspect(brokerPage, "/broker/listings", "broker-listings-desktop", desktop);
  await inspect(brokerPage, "/broker/listings/new", "broker-new-desktop", desktop);
  for (const [path, label] of [
    ["/broker", "broker-home-small"],
    ["/broker/listings", "broker-listings-small"],
    ["/broker/listings/new", "broker-new-small"],
  ]) await inspect(brokerPage, path, label, { width: 320, height: 700 });
  await brokerPage.getByRole("combobox", { name: "Language" }).selectOption("ar");
  await brokerPage.waitForFunction(() => document.documentElement.dir === "rtl");
  await inspect(brokerPage, "/broker", "broker-home-ar-mobile", mobile);
  await inspect(brokerPage, "/broker", "broker-home-ar-small", { width: 320, height: 700 });

  const admin = await browser.newContext({ viewport: mobile });
  await admin.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const adminPage = await admin.newPage();
  await signIn(adminPage, "admin@mapviu.test", adminPassword[1]);
  await inspect(adminPage, "/admin", "admin-mobile", mobile);
  await inspect(adminPage, "/admin", "admin-desktop", desktop);
  await inspect(adminPage, "/admin", "admin-small", { width: 320, height: 700 });
  console.log("UI screens render without horizontal overflow at mobile and desktop widths.");
} finally {
  await browser.close();
}
