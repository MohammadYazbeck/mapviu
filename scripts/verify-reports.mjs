import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const admin = accounts.split("## Admin")[1]?.split("## ")[0].match(/- Password:\s*`([^`]+)`/)?.[1];
const email = "broker.alpha@mapviu.test";
const password = accounts.split("\n").find(line => line.includes(email)).split("|")[3].trim().replaceAll("`", "");
const description = "Browser report check " + randomUUID();
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const db = new DatabaseSync("data/mapviu.sqlite", { open: true });
const find = () => db.prepare("SELECT id, screenshot_key FROM support_reports WHERE description = ?").get(description);

async function login(username, secret, route) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(12000);
  await page.context().addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
  await page.goto(origin + "/sign-in");
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await page.waitForURL(origin + route);
  return page;
}

try {
  const broker = await login(email, password, "/broker");
  const manager = await login("admin@mapviu.test", admin, "/admin");
  await broker.goto(origin + "/broker/profile");
  await broker.getByRole("button", { name: "Report a problem" }).click();
  const dialog = broker.getByRole("dialog");
  await dialog.getByLabel("Category").selectOption("technical");
  await dialog.getByLabel("Description").fill(description);
  await dialog.locator("input[type=file]").setInputFiles({ name: "check.png", mimeType: "image/png",
    buffer: await sharp({ create: { width: 30, height: 50, channels: 3, background: "green" } }).png().toBuffer() });
  await dialog.getByRole("button", { name: "Send report" }).click();
  await dialog.getByText("Your report was sent to the admin.").waitFor();
  const { id } = find();
  const url = origin + "/api/admin/reports/" + id;
  assert.equal((await broker.request.get(url)).status(), 403);
  assert.equal((await manager.request.get(url)).status(), 200);
  await manager.goto(origin + "/admin/reports");
  const row = manager.locator("main li").filter({ hasText: description });
  await row.waitFor();
  assert(await manager.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const pending = await manager.getByRole("link", { name: /Reports\s*\d+/ }).innerText();
  manager.on("dialog", d => d.accept());
  await row.getByRole("button", { name: "Resolve" }).click();
  await row.waitFor({ state: "hidden" });
  assert.equal((await manager.request.get(url)).status(), 404);
  await manager.setViewportSize({ width: 1280, height: 850 });
  await manager.getByRole("link", { name: "Resolved", exact: true }).click();
  await row.getByRole("button", { name: "Reopen" }).click();
  await row.waitFor({ state: "hidden" });
  await manager.context().addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
  await manager.goto(origin + "/admin/reports");
  await row.waitFor();
  assert.equal(await row.locator("a[href*='/api/admin/reports']").count(), 0);
  await row.getByRole("button", { name: "رفض" }).click();
  await row.waitFor({ state: "hidden" });
  console.log("Report submitted, protected, resolved, reopened and declined.", pending);
} finally {
  await browser.close();
  const row = find();
  if (row && !row.screenshot_key) {
    db.prepare("DELETE FROM audit_events WHERE subject_type = 'report' AND subject_id = ?").run(row.id);
    db.prepare("DELETE FROM support_reports WHERE id = ? AND description = ?").run(row.id, description);
  }
  db.close();
}
