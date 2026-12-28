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
  for (const [locale, width] of [["en", 360], ["ar", 320], ["en", 1280], ["ar", 820]]) {
    await language(locale);
    await page.setViewportSize({ width, height: 780 });
    await page.goto(origin + "/broker/listings");
    const filters = page.locator("button[title]").filter({ has: page.locator(".lucide-sliders-horizontal") });
    await filters.click();
    const modal = page.getByRole("dialog");
    await modal.locator("select[name=type]").selectOption("apartment");
    await modal.locator("select[name=bedrooms]").selectOption("3");
    await modal.locator("[name=floorMin]").fill("٠");
    await modal.locator("[name=areaMin]").fill("١٥٠");
    await modal.getByRole("button", { name: locale === "ar" ? "دونم" : "Dunums" }).click();
    assert.equal(await modal.locator("[name=areaMin]").inputValue(), "0.15");
    assert(await modal.evaluate(el => el.scrollWidth <= el.clientWidth));
    await modal.locator("select[name=type]").selectOption("land");
    assert.equal(await modal.locator("[name=bedrooms]").count(), 0);
    await modal.locator("footer button").last().click();
    await page.waitForURL(/type=land/);
    assert.equal(new URL(page.url()).searchParams.get("areaMin"), "0.15");
    assert.equal(new URL(page.url()).searchParams.get("bedrooms"), null);
    await filters.filter({ hasText: "2" }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(origin + "/broker/listings?sort=modified");
    const item = page.locator("main li a[href*='filters=']").first();
    await item.click();
    await page.locator('a.workspace-kicker[href*="sort=modified"]').click();
    await page.waitForURL(origin + "/broker/listings?sort=modified");
    console.log("Listing filters passed", locale, width);
  }
} finally {
  await browser.close();
}
