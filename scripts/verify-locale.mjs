import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("http://localhost:3000/sign-in");
  assert.equal(await page.locator("html").getAttribute("lang"), "ar");
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  await page.getByRole("heading", { name: "دخول الوسطاء" }).waitFor();
  await page.screenshot({ path: "data/sign-in-ar-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.getByRole("heading", { name: "Broker access" }).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.equal(await page.locator("html").getAttribute("dir"), "ltr");
  await page.goto("http://localhost:3000/");
  await page.getByText("Parcel Map").waitFor({ state: "attached" });
  await page.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await page.getByText("خريطة المقاسم").waitFor({ state: "attached" });
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  assert.equal(await page.locator(".leaflet-container").getAttribute("dir"), null);
  await page.screenshot({ path: "data/map-ar-mobile.png", fullPage: true });
  const document = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
  const alpha = document.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
  if (!alpha) throw new Error("Seed local test accounts first.");
  const password = alpha.split("|")[3].trim().replaceAll("`", "");
  await page.goto("http://localhost:3000/sign-in");
  await page.getByLabel("البريد الإلكتروني").fill("broker.alpha@mapviu.test");
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).last().click();
  await page.waitForURL("**/broker");
  await page.goto("http://localhost:3000/broker/listings/new");
  await page.getByRole("group", { name: "نوع العقار" }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `Arabic broker form overflows by ${overflow}px`);
  await page.screenshot({ path: "data/listing-form-ar-mobile.png", fullPage: true });
  console.log("Arabic default, RTL, English switch, and map locale passed.");
} finally {
  await browser.close();
}
