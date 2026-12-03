import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const document = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const accounts = [
  ["broker.alpha@mapviu.test", "/broker"],
  ["broker.beta@mapviu.test", "/broker"],
  ["broker.pending@mapviu.test", "/broker"],
].map(([email, path]) => {
  const line = document.split("\n").find((entry) => entry.includes(email));
  assert.ok(line, `Missing test account: ${email}`);
  return { email, password: line.split("|")[3].trim().replaceAll("`", ""), path };
});
const adminPassword = document.match(/- Password: `([^`]+)`/)?.[1];
assert.ok(adminPassword, "Missing admin password in test-account file.");
accounts.push({ email: "admin@mapviu.test", password: adminPassword, path: "/admin" });

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
try {
  const selected = accounts.filter((entry) => !process.argv[2] || entry.email === process.argv[2]);
  for (const [index, account] of selected.entries()) {
    if (index === 3) await new Promise((resolve) => setTimeout(resolve, 12000));
    const context = await browser.newContext();
    await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
    try {
      const page = await context.newPage();
      await page.goto(`${origin}/sign-in`);
      await page.getByLabel("Email").fill(account.email);
      await page.getByLabel("Password").fill(account.password);
      await page.getByRole("button", { name: "Sign in" }).last().click();
      await page.waitForURL(`${origin}${account.path}`, { timeout: 10000 }).catch(async () => {
        const alerts = await page.getByRole("alert").allTextContents();
        throw new Error(`${account.email}: sign-in stayed on ${page.url()} (${alerts.join("; ") || "no error shown"})`);
      });
      await page.getByRole("heading", { level: 1 }).waitFor();
      console.log(`${account.email}: signed in to ${account.path}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
