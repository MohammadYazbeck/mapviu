import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const document = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const alpha = document.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
if (!alpha) throw new Error("Seed local test accounts first.");
const password = alpha.split("|")[3].trim().replaceAll("`", "");

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const context = await browser.newContext({ viewport });
    await context.addCookies([{ name: "mapviu_locale", value: "en", url: "http://localhost:3000" }]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("http://localhost:3000/sign-in");
    await page.getByLabel("Email").fill("broker.alpha@mapviu.test");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await page.waitForURL("**/broker");
    await page.goto("http://localhost:3000/broker/listings");
    await page.getByRole("heading", { name: "Listings" }).waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.screenshot({ path: `data/listings-${viewport.width}.png`, fullPage: true });
    console.log(`${viewport.width}px: overflow=${overflow}, errors=${errors.length}`);
    if (overflow || errors.length) throw new Error(`Layout check failed: ${errors.join("; ")}`);
    await page.getByRole("link", { name: "Test plot - Abdoun" }).click();
    await page.getByRole("button", { name: "5 Review", exact: true }).click();
    await page.getByRole("button", { name: /Save changes|Save as draft/ }).waitFor();
    const statusSection = page.getByRole("heading", { name: "Status", exact: true }).locator("..");
    await statusSection.getByRole("button", { name: "Sold", exact: true }).waitFor();
    await statusSection.getByRole("button", { name: "Archived", exact: true }).waitFor();
    if (await statusSection.getByRole("button", { name: "Rented", exact: true }).count()) {
      throw new Error("A sale-only listing must not offer Rented status.");
    }
    const detailOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.screenshot({ path: `data/listing-detail-${viewport.width}.png`, fullPage: true });
    console.log(`${viewport.width}px detail: overflow=${detailOverflow}, errors=${errors.length}`);
    if (detailOverflow || errors.length) throw new Error(`Detail layout check failed: ${errors.join("; ")}`);
    await context.close();
  }
} finally {
  await browser.close();
}
