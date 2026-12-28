import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const email = "broker.alpha@mapviu.test";
const account = readFileSync("TEST_ACCOUNTS.local.md", "utf8").split("\n").find(line => line.includes(email));
const password = account.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const context = await browser.newContext({ hasTouch: true });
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
  for (const width of [1280, 360]) {
    const mobile = width === 360;
    await page.setViewportSize({ width, height: 800 });
    await page.goto(origin);
    const button = name => page.getByRole("button", { name, exact: true });
    await button("Site plan").click();
    const search = page.getByRole("searchbox");
    await search.fill("244");
    await search.press("Enter");
    await page.getByRole("button", { name: /Property number 244/ }).first().click();
    const directions = page.locator('a[href*="maps/dir"]').first();
    const selected = await directions.getAttribute("href");
    if (mobile) {
      await language("ar");
      await page.reload();
    }
    const ruler = button(mobile ? "قياس الواجهة" : "Measure frontage");
    await ruler.click();
    const map = page.locator(".leaflet-container");
    const box = await map.boundingBox();
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    const pick = (dx, dy) => mobile ? page.touchscreen.tap(x + dx, y + dy) : page.mouse.click(x + dx, y + dy);
    const clear = button(mobile ? "مسح القياس" : "Clear measurement");
    const distance = page.locator(".frontage-distance");
    // Leaflet keeps fading tooltips in the DOM briefly after a redraw.
    const waitForSegments = n => page.waitForFunction(count =>
      document.querySelectorAll(".frontage-distance").length === count, n);
    assert(await clear.isDisabled());
    await pick(-65, 0);
    await page.getByText(mobile ? "حدد النقطة الثانية" : "Select the second point").waitFor();
    await pick(65, 0);
    await distance.waitFor();
    const result = await distance.textContent();
    assert.match(result, /^≈ [0-9]+\.[0-9]{2} m$/);
    const rect = await distance.boundingBox();
    assert(Math.abs(rect.x + rect.width / 2 - x) < 4 && rect.y + rect.height < y);
    await pick(65, 100);
    await waitForSegments(2);
    await pick(-65, 100);
    await waitForSegments(3);
    const total = page.locator(".mapivu-map section [role=status] bdi").last();
    const numeric = text => Number(text.split(" ")[1]);
    const sum = (await distance.allTextContents()).reduce((value, label) => value + numeric(label), 0);
    const displayed = await total.textContent();
    assert(Math.abs(numeric(displayed) - sum) < 0.021, JSON.stringify({ displayed, sum, labels: await distance.allTextContents() }));
    const reopen = button(mobile ? "فتح الشكل" : "Reopen shape");
    const area = page.locator(".mapivu-map section [role=status]").filter({ hasText: "m²" });
    await pick(-65, 0);
    await reopen.waitFor();
    const [sqm, dunums] = (await area.locator("bdi").allTextContents()).map(numeric);
    const expected = numeric(result) ** 2 * 100 / 130;
    assert(Math.abs(sqm - expected) < expected * 0.002);
    assert(Math.abs(sqm / 1000 - dunums) < 0.000011);
    await reopen.click();
    await area.waitFor({ state: "detached" });
    await waitForSegments(3);
    await button(mobile ? "تراجع عن آخر نقطة" : "Undo last point").click();
    await waitForSegments(2);
    assert.equal(await distance.count(), 2);
    await pick(-45, 100);
    await waitForSegments(3);
    if (!mobile) {
      await page.mouse.wheel(0, -180);
      await page.waitForTimeout(600);
      assert.equal(await distance.first().textContent(), result);
    }
    await clear.click();
    await waitForSegments(0);
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5;
      await pick(Math.round(100 * Math.cos(angle)), Math.round(100 * Math.sin(angle)));
    }
    await waitForSegments(9);
    await pick(0, 0);
    await pick(100, 0);
    await waitForSegments(10);
    await area.waitFor();
    const boxes = await distance.evaluateAll(elements => elements.filter(el => el.style.visibility === "visible")
      .map(el => el.getBoundingClientRect().toJSON()));
    assert(boxes.length > 0);
    boxes.forEach((box, i) => assert(boxes.slice(i+1).every(other =>
      box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top)));
    await button(mobile ? "أطوال الأضلاع" : "Segment lengths").click();
    assert.equal(await page.locator(".mapivu-map section ol li").count(), 10);
    await clear.click();
    await waitForSegments(0);
    for (const [dx, dy] of [[-60,-60],[60,60],[60,-60],[-60,60],[-60,-60]]) await pick(dx, dy);
    await reopen.waitFor();
    assert.equal(await area.count(), 0);
    await clear.click();
    await waitForSegments(0);
    await pick(-25, 0);
    await pick(25, 0);
    await distance.waitFor();
    assert.notEqual(await distance.textContent(), result);
    if (mobile) await button("إنهاء القياس").click();
    else await page.keyboard.press("Escape");
    await distance.waitFor({ state: "detached" });
    assert.equal(await directions.getAttribute("href"), selected);
    await ruler.waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log("Frontage passed", width, result);
  }
} finally {
  await browser.close();
}
