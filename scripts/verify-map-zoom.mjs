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
  await page.route("**/api/geocoding", route => route.fulfill({ json: { locality: "Yafour" } }));
  const client = await context.newCDPSession(page);
  const map = page.locator(".leaflet-container:visible");
  const scale = () => page.evaluate(() => visualViewport.scale);
  const zoom = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith("mapivu.map.view.") && !key.endsWith(":search"));
    return JSON.parse(localStorage.getItem(key)).zoom;
  });
  async function pinch(opening) {
    await map.evaluate(el => el.scrollIntoView({block:"center", behavior:"instant"}));
    const box = await map.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height * 0.41;
    assert(await map.evaluate((el, [x, y]) => [-70, 70].every(dx =>
      el.contains(document.elementFromPoint(x + dx, y))), [x, y]));
    for (let i = 0; i <= 8; i++) {
      const radius = 30 + (opening ? i : 8-i) * 5;
      await client.send("Input.dispatchTouchEvent", { type: i ? "touchMove" : "touchStart",
        touchPoints: [{x: x-radius,y,id:1}, {x:x+radius,y,id:2}] });
      await page.waitForTimeout(35);
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(700);
    assert.equal(await scale(), 1);
  }
  async function checkLabels() {
    const boxes = await page.locator(".parcel-number-label:visible").evaluateAll(nodes =>
      nodes.map(el => {
        const rect = el.getBoundingClientRect();
        return { ...rect.toJSON(), number: el.textContent, clipped: el.firstChild.scrollWidth > el.clientWidth };
      }));
    assert(boxes.length > 0);
    for (const [i, box] of boxes.entries()) {
      assert(!box.clipped, box.number);
      assert(boxes.slice(i+1).every(other => box.right < other.left || other.right < box.left ||
        box.bottom < other.top || other.bottom < box.top));
    }
    console.log("Labels", boxes.length, "zoom", await zoom());
  }
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", {value:true}));
  await client.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 44 } });
  await page.goto(origin);
  const search = page.getByRole("searchbox");
  async function focusSearch() {
    await search.waitFor();
    const fontSize = await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    assert(fontSize >= 16, `Mobile search is only ${fontSize}px before focus`);
    const before = await zoom();
    await search.tap();
    assert.equal(await scale(), 1);
    assert.equal(await zoom(), before);
  }
  await search.waitFor();
  const header = await page.locator(".map-screen header").boundingBox();
  assert(header.y >= 44 && (await search.boundingBox()).y >= header.y + header.height);
  await page.route("**/api/places", route => route.abort());
  for (const [locale, name, longitude] of [
    ["ar", "الصبورة", 36.1253], ["ar", "يعفور", 36.0985559],
    ["en", "As-Saboura", 36.1253], ["en", "Yafour", 36.0985559],
  ]) {
    if (await page.locator("html").getAttribute("lang") !== locale) {
      await language(locale);
      await page.reload();
    }
    await focusSearch();
    const choice = page.getByRole("button", { name, exact: true });
    await choice.evaluate(button => button.addEventListener("pointerdown", () => document.activeElement.blur(), {once:true}));
    await choice.tap();
    await page.waitForFunction(lng => {
      const key = Object.keys(localStorage).find(key => key.startsWith("mapivu.map.view.") && !key.endsWith(":search"));
      const view = JSON.parse(localStorage.getItem(key));
      return view?.zoom === 14 && Math.abs(view.lng - lng) < 0.001 && Math.abs(view.lat - 33.51525) < 0.001;
    }, longitude, { timeout: 5000 });
    assert.equal(await search.inputValue(), name);
    await search.clear();
  }
  await page.unroute("**/api/places");
  await page.getByRole("button", { name: "Site plan", exact: true }).click();
  await focusSearch();
  await search.fill("244");
  await search.press("Enter");
  await page.getByRole("button", { name: /Property number 244/ }).first().click();
  await page.waitForTimeout(700);
  const original = await zoom();
  await pinch(true);
  assert(await zoom() > original);
  await checkLabels();
  await pinch(false);
  assert.equal(await zoom(), original);
  await pinch(true);
  assert(await zoom() > original);
  await checkLabels();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(500);
  await checkLabels();
  await page.mouse.move(580, 400);
  for (let i = 0; i < 3; i++) {
    const before = await zoom();
    await page.mouse.wheel(0, 60);
    await page.waitForTimeout(650);
    assert((await zoom()) < before);
    if (await zoom() >= 17) await checkLabels();
    assert.equal(await scale(), 1);
  }
  await page.setViewportSize({width: 375, height: 812});
  await page.goto(origin + "/broker/listings/new");
  await page.getByRole("button", { name: "3 Location", exact: true }).click();
  const field = page.getByRole("searchbox", { name: "Search place" });
  assert(await field.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
  await pinch(true);
  await pinch(false);
  console.log("Page scale unchanged after pinching both maps.");
} finally {
  await browser.close();
}
