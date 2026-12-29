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
  const { items } = await (await page.request.get(origin + "/api/broker/listings")).json();
  const item = items.find(row => row.publicationState === "published" && row.salePrice && row.dataVersion);
  assert(item, "Requires a published sale listing in the local test account");
  const url = origin + "/broker/listings/" + item.id;
  const api = origin + "/api/broker/listings/" + item.id;
  const original = await (await page.request.get(api)).json();
  let payload;
  await page.route(api, route => {
    if (route.request().method() !== "PATCH") return route.continue();
    payload = route.request().postDataJSON();
    return route.fulfill({ json: { ...original, ...payload, version: original.version + 1 } });
  });
  for (const [locale, width] of [["en", 375], ["ar", 320], ["en", 1280]]) {
    await language(locale);
    await page.setViewportSize({width,height:812});
    await page.goto(url);
    const sections = page.locator(".edit-group > h2 button:visible");
    await sections.first().waitFor();
    assert.equal(await sections.count(), 5);
    assert.equal(await page.locator(".listing-steps").count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await sections.nth(1).click();
    const price = page.locator("#salePrice");
    await price.fill("");
    await sections.nth(1).click();
    const save = page.locator(".listing-editor .listing-primary");
    await save.click();
    await price.waitFor();
    assert(await price.evaluate(input => document.activeElement === input));
    await price.fill("123456");
    await sections.nth(1).click();
    await sections.nth(4).click();
    await sections.nth(3).click();
    assert.equal(await sections.evaluateAll(nodes => nodes.filter(n => n.ariaExpanded === "true").length), 2);
    const warning = page.waitForEvent("dialog");
    page.once("dialog", dialog => dialog.dismiss());
    await page.locator("a.workspace-kicker").click();
    assert.equal((await warning).type(), "confirm");
    assert.equal(page.url(), url);
    payload = null;
    await save.click();
    await page.waitForFunction(() => document.querySelector(".listing-actions [role=status]")?.textContent?.match(/Changes saved|تم حفظ التغييرات/));
    assert.equal(payload.salePrice, 123456);
    for (const key of ["title","contactName","city","areaSquareMeters","parcelKey","description"]) {
      assert.equal(payload[key], original[key], key);
    }
    await page.locator('button[aria-controls="listing-sharing"]').click();
    await page.waitForFunction(() => {
      const top = document.getElementById("share-heading").getBoundingClientRect().top;
      return top >= 0 && top < innerHeight - 100;
    });
    await page.goto(origin + "/broker/listings/new");
    await page.locator(".listing-steps:visible").first().waitFor();
    assert.equal(await page.locator(".listing-steps button:visible").count(), 5);
    console.log("Editor and creation passed", locale, width);
  }
} finally {
  await browser.close();
}
