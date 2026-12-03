import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerLine = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const brokerPassword = brokerLine?.split("|")[3]?.trim().replaceAll("`", "");
const adminPassword = accounts.match(/- Password: `([^`]+)`/)?.[1];
assert.ok(brokerPassword && adminPassword, "Seed local test accounts first.");

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
try {
  for (const [role, email, password, basePaths] of [
    ["broker", "broker.alpha@mapviu.test", brokerPassword, ["/broker", "/broker/listings"]],
    ["admin", "admin@mapviu.test", adminPassword, ["/admin"]],
  ]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 850 } });
      await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
      const page = await context.newPage();
      await page.goto(`${origin}/sign-in`);
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).last().click();
      await page.waitForURL(role === "admin" ? "**/admin" : "**/broker");
      await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Map" }).click();
      await page.waitForURL(origin + "/");
      await page.getByRole("link", { name: "Workspace" }).click();
      await page.waitForURL(role === "admin" ? "**/admin" : "**/broker");
      const paths = [...basePaths];
      if (role === "admin") {
        await page.getByRole("button", { name: "All", exact: true }).click();
        const inspection = await page.locator('a[href^="/admin/brokers/"]').all();
        for (const link of inspection) {
          const href = await link.getAttribute("href");
          if (href && !paths.includes(href)) paths.push(href);
        }
      }
      for (const width of [320, 390, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 850 });
        for (const path of paths) {
        await page.goto(`${origin}${path}`);
        await page.locator("main").waitFor();
        const result = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          broken: [...document.querySelectorAll("main img")].filter((img) => img.complete && img.naturalWidth === 0).length,
          images: document.querySelectorAll("main img").length,
          rows: document.querySelectorAll("main li a.group").length,
        }));
        assert.ok(result.overflow <= 1, `${role} ${width} ${path}: horizontal overflow ${result.overflow}px`);
        assert.equal(result.broken, 0, `${role} ${width} ${path}: broken images`);
        if (width < 1024) {
          const nav = page.locator(".mobile-app-nav");
          assert.ok(await nav.isVisible(), `${role} ${width} ${path}: missing mobile navigation`);
          const box = await nav.boundingBox();
          assert.ok(box && Math.abs(box.y + box.height - 850) <= 1, `${role} ${width} ${path}: navigation not pinned to bottom`);
          if (role === "broker") {
            const addIcon = nav.getByRole("link", { name: "Add" }).locator("span").first();
            const circle = await addIcon.evaluate((element) => {
              const { width, height } = element.getBoundingClientRect();
              return { width, height, radius: parseFloat(getComputedStyle(element).borderTopLeftRadius) };
            });
            assert.equal(circle.width, circle.height, `${role} ${width} ${path}: Add button is not square`);
            assert.ok(circle.radius >= circle.width / 2, `${role} ${width} ${path}: Add button is not circular`);
          }
        }
        if (width === 1280) {
          const desktopNav = page.getByRole("navigation", { name: "Navigation", exact: true });
          assert.ok(await desktopNav.isVisible(), `${role} ${path}: missing desktop navigation`);
          assert.ok(!(await page.locator(".mobile-app-nav").isVisible()), `${role} ${path}: mobile navigation still visible`);
          if (path === `/${role}`) {
            assert.equal(await desktopNav.getByRole("link", { name: "Overview" }).getAttribute("aria-current"), "page");
            await page.screenshot({ path: `data/app-${role}-desktop-header.png` });
          }
        }
        if (width === 390 && (path === "/broker" || path === "/broker/listings" || path === "/admin")) {
          await page.screenshot({ path: `data/app-${role}-${path === "/broker/listings" ? "listings" : "home"}-mobile.png`, fullPage: false });
        }
        if (role === "broker" && width === 390 && path === "/broker/listings") {
          await page.getByRole("button", { name: "Filter listings" }).click();
          const sheet = page.getByRole("dialog", { name: "Filter listings" });
          assert.ok(await sheet.isVisible());
          await page.waitForTimeout(220);
          await page.screenshot({ path: "data/app-broker-filter-mobile.png" });
          await sheet.getByRole("radio", { name: "Available" }).check();
          await sheet.getByRole("button", { name: "Apply" }).click();
          await page.waitForURL(/status=available/);
          console.log("broker mobile filter: sheet applies status");
        }
        console.log(`${role} ${width} ${path}: ${result.rows} property rows, ${result.images} images, no overflow or broken images`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 850 });
      await page.goto(`${origin}/${role}`);
      await page.getByRole("combobox", { name: "Language" }).selectOption("ar");
      await page.waitForFunction(() => document.documentElement.dir === "rtl");
      await page.getByRole("navigation", { name: "التنقل", exact: true }).waitFor({ state: "visible" });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1));
      await page.screenshot({ path: `data/app-${role}-arabic-desktop-header.png` });
      await page.getByRole("combobox", { name: "اللغة" }).selectOption("en");
      await page.waitForFunction(() => document.documentElement.dir === "ltr");
      console.log(`${role} desktop language switch: English/Arabic/English`);
      await page.setViewportSize({ width: 320, height: 850 });
      await page.goto(origin);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1), "map header overflows at 320px");
      if (role === "broker") {
        await context.addCookies([{ name: "mapviu_locale", value: "ar", url: origin }]);
        await page.setViewportSize({ width: 320, height: 850 });
        await page.goto(`${origin}/broker/listings`);
        await page.getByRole("navigation", { name: "التنقل في التطبيق" }).waitFor({ state: "visible" });
        assert.ok(await page.evaluate(() => document.documentElement.dir === "rtl"));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1));
        await page.screenshot({ path: "data/app-broker-ar-mobile.png" });
        console.log("broker Arabic 320: RTL and no overflow");
      }
      await context.close();
  }
} finally {
  await browser.close();
}
