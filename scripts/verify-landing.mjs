import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
mkdirSync(".superdesign/tmp", { recursive: true });

try {
  for (const { locale, width, height, name } of [
    { locale: "en", width: 1440, height: 900, name: "desktop-en" },
    { locale: "ar", width: 1440, height: 900, name: "desktop-ar" },
    { locale: "en", width: 390, height: 844, name: "mobile-en" },
    { locale: "ar", width: 320, height: 568, name: "mobile-ar" },
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addCookies([{ name: "mapviu_locale", value: locale, url: origin }]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin);
    await page.getByRole("heading", { level: 1, name: "MAPIVU" }).waitFor();
    await page.locator(".landing-hero-media img").evaluate(async (img) => {
      if (!img.complete) await new Promise((resolve) => img.addEventListener("load", resolve, { once: true }));
      if (!img.naturalWidth) throw new Error("Hero image did not load");
    });
    const heroSource = await page.locator(".landing-hero-media img").evaluate((img) => img.currentSrc);
    const heroUrl = new URL(heroSource);
    const heroPath = heroUrl.searchParams.get("url") ?? heroUrl.pathname;
    assert.equal(heroPath, width <= 700 ? "/landing-hero-mobile.webp" : "/landing-hero.webp", `${name} uses the wrong hero image`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, `${name} has horizontal overflow`);
    const highlights = await page.locator(".landing-highlights").boundingBox();
    assert.ok(highlights && highlights.y < height - 8, `${name} hides the next section`);
    await page.screenshot({ path: `.superdesign/tmp/landing-${name}.png`, fullPage: true, caret: "initial" });
    assert.deepEqual(errors, [], `${name} page errors`);
    if (name === "mobile-en") {
      await page.getByRole("link", { name: "Create broker account" }).first().click();
      await page.waitForURL(`${origin}/sign-in?mode=register`);
      assert.equal(await page.getByRole("button", { name: "Create account" }).first().getAttribute("aria-pressed"), "true");
    }
    if (name === "desktop-en") {
      await page.getByRole("button", { name: "Language" }).click();
      await page.getByRole("menuitemradio", { name: "العربية" }).click();
      await page.waitForFunction(() => document.documentElement.dir === "rtl");
    }
    await context.close();
  }
  console.log("Public landing, responsive imagery, RTL/LTR layout, and registration CTA verified.");
} finally {
  await browser.close();
}
