import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const email = "broker.alpha@mapviu.test";
const account = readFileSync("TEST_ACCOUNTS.local.md", "utf8").split("\n").find(line => line.includes(email));
const password = account.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: {width: 375, height: 812} });
  const language = value => context.addCookies([{ name: "mapviu_locale", value, url: origin }]);
  await language("en");
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(origin + "/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(origin + "/broker");
  await page.locator('.mobile-app-nav a[href="/broker/profile"]').click();
  await page.waitForURL(origin + "/broker/profile");
  const uploads = page.locator(".account-uploads button");
  await uploads.first().waitFor();
  assert.equal(await uploads.count(), 2);
  const nav = page.locator(".mobile-app-nav");
  const normal = await nav.boundingBox();
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", {value:true}));
  await page.reload();
  await page.locator("html[data-installed]").waitFor();
  const installed = await nav.boundingBox();
  console.log("Navigation heights", normal.height, installed.height);
  assert(installed.height > normal.height);
  for (const locale of ["ar", "en"]) {
    await page.setViewportSize({width:375,height:812});
    const option = page.locator(`.account-settings button[lang="${locale}"]`);
    await option.tap();
    await page.locator(`html[lang="${locale}"]`).waitFor();
    await page.locator(".account-main h1").filter({hasText: locale === "ar" ? "الحساب" : "Account"}).waitFor();
    await page.locator(".mobile-app-nav a[href='/broker']").tap();
    await page.waitForURL(origin + "/broker");
    await page.locator(".mobile-app-nav a[href='/broker/profile']").tap();
    await page.waitForURL(origin + "/broker/profile");
    assert.equal(await option.getAttribute("aria-pressed"), "true");
    await page.reload();
    await uploads.first().waitFor();
    assert.equal(await page.locator("html").getAttribute("dir"), locale === "ar" ? "rtl" : "ltr");
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:844});
      const [a,b] = await uploads.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
      assert.equal(a.top,b.top);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await nav.isVisible(), width < 1024);
      console.log(locale,width,"aligned");
    }
  }
  await page.setViewportSize({width:375,height:812});
  await page.route("**/api/broker/profile/cover*", route => {
    if (route.request().method() === "GET") return route.fulfill({ path: "public/logo.png" });
    return route.fulfill({json:{id:"test-cover"}});
  });
  const cover = page.locator('.account-identity img[src*="/cover"]');
  const remove = page.locator(".account-identity > div > button");
  page.on("dialog", dialog => dialog.accept());
  if (await cover.count()) {
    await remove.click();
    await cover.waitFor({state:"detached"});
  }
  const compact = await page.locator(".account-identity").boundingBox();
  await page.locator(".account-uploads input").last().setInputFiles("public/logo.png");
  await cover.waitFor();
  assert((await page.locator(".account-identity").boundingBox()).height > compact.height + 100);
  await remove.click();
  await cover.waitFor({state:"detached"});
  await page.locator(".account-settings > button").first().click();
  await page.locator("dialog.password-dialog").waitFor();
  await page.keyboard.press("Escape");
  console.log("Cover and account dialog passed");
} finally {
  await browser.close();
}
