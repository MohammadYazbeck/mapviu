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
  page.setDefaultTimeout(12000);
  await page.goto(origin + "/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(origin + "/broker");
  const fits = async p => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow");
  for (const [locale, width] of [["en", 360], ["ar", 320], ["en", 1280], ["ar", 820]]) {
    await language(locale);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(origin + "/broker/listings/collections?new=1");
    const add = page.getByRole("button", { name: locale === "ar" ? /إضافة$/ : /Add$/ }).first();
    await add.click();
    await page.locator("main input[type=checkbox]").first().uncheck();
    await fits(page);
    const href = await page.locator('a[href*="preview?data="]').getAttribute("href");
    assert.equal(JSON.parse(new URL(href, origin).searchParams.get("data")).orderId, null);
    await page.goto(origin + href);
    await fits(page);
    const card = page.locator("main:visible li a").first();
    await card.waitFor();
    assert(await card.locator("img").evaluate(img => img.naturalWidth > 0));
    await card.click();
    await page.locator(".shared-page:visible").first().waitFor();
    await fits(page);
    await page.locator('a[href*="preview?data="]:visible').first().click();
    await card.waitFor();
    console.log("Collection preview passed", locale, width);
  }
} finally {
  await browser.close();
}
