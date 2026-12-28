import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const email = "broker.alpha@mapviu.test";
const account = readFileSync("TEST_ACCOUNTS.local.md", "utf8").split("\n").find(line => line.includes(email));
const password = account.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const context = await browser.newContext();
  const language = value => context.addCookies([{ name: "mapviu_locale", value, url: origin }]);
  await language("en");
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(origin + "/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(origin + "/broker");
  await page.addInitScript(() => {
    window.open = url => { window.sent = url; };
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async value => { window.copied = value; } } });
  });
  const descriptions = { en: "Apartment · For sale", ar: "شقة · للبيع" };
  const path = "/s/browser-check";
  await page.route("**/api/broker/listings/*/shares", route => route.fulfill({ status: 201, json: {
    token: "browser-check", descriptions, expiresAt: new Date(Date.now() + 60000).toISOString(),
  } }));
  for (const [locale, width] of [["en", 1280], ["ar", 320]]) {
    await language(locale);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(origin + "/broker/listings?publication=published");
    await page.locator("main li button:has(.lucide-share-2)").first().click();
    const dialog = page.locator("dialog[open]");
    await dialog.locator('button[type="submit"]').click();
    const button = name => dialog.getByRole("button", { name, exact: true });
    const copyText = button(locale === "ar" ? "نسخ الوصف" : "Copy description");
    await copyText.click();
    assert.equal(await page.evaluate(() => window.copied), descriptions[locale]);
    await dialog.locator("summary").click();
    const edited = descriptions[locale] + "\nA & B + 10%";
    await dialog.locator("textarea").fill(edited);
    await copyText.click();
    assert.equal(await page.evaluate(() => window.copied), edited);
    await button(locale === "ar" ? "نسخ الرابط" : "Copy link").click();
    assert.equal(await page.evaluate(() => window.copied), origin + path);
    await button(locale === "ar" ? "واتساب" : "WhatsApp").click();
    const target = new URL(await page.evaluate(() => window.sent));
    assert.equal(target.origin, "https://wa.me");
    const text = target.searchParams.get("text");
    assert(text.startsWith(edited) && text.endsWith(origin + path));
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    console.log("Quick share passed", locale, width);
  }
} finally {
  await browser.close();
}
