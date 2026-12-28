import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import axe from "axe-core";

const origin = "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
function passwordFor(email) {
  const row = accounts.split("\n").find((line) => line.includes(email));
  if (!row) throw new Error("Seed local test accounts first.");
  return row.split("|")[3].trim().replaceAll("`", "");
}
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
async function signIn(context, email) {
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(passwordFor(email));
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL("**/broker");
  return page;
}
async function audit(page) {
  await page.addScriptTag({ content: axe.source });
  const result = await page.evaluate(async () => window.axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  }));
  assert.deepEqual(result.violations.map((violation) => violation.id), []);
}
try {
  const alpha = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await alpha.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  const page = await signIn(alpha, "broker.alpha@mapviu.test");
  await page.goto(`${origin}/broker/orders`);
  await page.getByRole("heading", { name: "Orders" }).waitFor();
  await audit(page);
  const title = `Follow-up ${Date.now()}`;
  await page.getByRole("link", { name: "New order" }).click();
  let matches = 0;
  page.on("request", request => { if (request.url().endsWith("/api/broker/orders/matches")) matches++; });
  await page.getByLabel("Listing name").fill(title);
  await page.getByLabel("Order details").fill("Client requests a ground-floor apartment.\nCall back next week.");
  await page.getByLabel("Client name").fill("Example Client");
  await page.getByLabel("Client phone").fill("+963 999 111 222");
  await page.getByLabel("Preferred location").fill(title);
  await audit(page);
  await page.getByRole("button", { name: "Create order" }).click();
  await page.waitForURL(/\/broker\/orders\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").at(-1);
  assert.ok(id);
  await page.getByRole("heading", { name: title }).waitFor();
  assert.equal(matches, 0);
  assert.equal(await page.getByLabel("Preferred location").inputValue(), title);
  await page.getByRole("button", { name: "Find matching properties" }).click();
  await page.getByText("No matching properties.").waitFor({ timeout: 5000 });
  assert.equal(matches, 1);
  await audit(page);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  await page.screenshot({ path: "data/order-detail-mobile.png", fullPage: true });

  const beta = await browser.newContext();
  await beta.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  await signIn(beta, "broker.beta@mapviu.test");
  assert.equal((await beta.request.get(`${origin}/api/broker/orders/${id}`)).status(), 404);
  const attemptEdit = orderId => beta.request.patch(`${origin}/api/broker/orders/${orderId}`, { data: {
    listingName: title, requestText: "Unauthorized edit", ownerName: "Other Owner", ownerPhone: "+963 999 111 222", expectedVersion: 1,
  } });
  const missing = await attemptEdit("missing");
  const denied = await attemptEdit(id);
  // Expired test accounts are rejected before the order lookup.
  assert.ok([403, 404].includes(denied.status()));
  assert.equal(denied.status(), missing.status());
  assert.deepEqual(await denied.json(), await missing.json());
  await beta.close();

  await page.getByLabel("Order details").fill("Updated follow-up note with a longer request for a ground-floor apartment.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("status").filter({ hasText: "Order saved." }).waitFor();
  assert.equal(matches, 1);
  await page.goto(`${origin}/broker/orders`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("searchbox", { name: "Search orders" }).fill(title);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: new RegExp(title) }).waitFor();
  await page.waitForLoadState("networkidle");
  await audit(page);
  await page.screenshot({ path: "data/orders-list-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 320, height: 720 });
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  const navRects = await page.locator(".mobile-app-nav a").evaluateAll((links) => links.map((link) => {
    const rect = link.getBoundingClientRect();
    return { left: rect.left, right: rect.right };
  }));
  assert.ok(navRects.every((rect, index) => index === 0 || navRects[index - 1].right <= rect.left + 1));
  const addCenter = await page.locator('.mobile-app-nav a[href="/broker/listings/new"]').evaluate((link) => {
    const rect = link.getBoundingClientRect();
    return rect.left + rect.width / 2;
  });
  assert.ok(Math.abs(addCenter - 160) <= 2);
  await page.screenshot({ path: "data/orders-list-320.png", fullPage: true });
  await page.getByRole("link", { name: new RegExp(title) }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete order" }).click();
  await page.waitForURL(`${origin}/broker/orders`);
  assert.equal((await alpha.request.get(`${origin}/api/broker/orders/${id}`)).status(), 404);

  await alpha.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  await page.goto(`${origin}/broker/orders/new`);
  await page.getByRole("heading", { name: "طلب جديد" }).waitFor();
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  await audit(page);
  await alpha.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/broker/orders`);
  await page.getByRole("heading", { name: "Orders" }).waitFor();
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  await alpha.close();
  console.log("Orders workflow passed: create, edit, search, delete, tenant isolation, RTL, mobile/desktop, accessibility.");
} finally {
  await browser.close();
}
