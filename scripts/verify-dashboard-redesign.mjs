import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const origin = process.env.MAPIVU_TEST_ORIGIN ?? "http://localhost:3000";
const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerLine = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const brokerPassword = brokerLine?.split("|")[3]?.trim().replaceAll("`", "");
const adminPassword = accounts.split("## Admin")[1]?.match(/- Password:\s*`([^`]+)`/)?.[1];
assert.ok(brokerPassword && adminPassword);

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  for (const [role, email, password, path] of [
    ["broker", "broker.alpha@mapviu.test", brokerPassword, "/broker"],
    ["admin", "admin@mapviu.test", adminPassword, "/admin"],
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: "mapviu_locale", value: "en", url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}/sign-in`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await page.waitForURL(`${origin}${path}`);

    for (const locale of ["en", "ar"]) {
      await context.addCookies([{ name: "mapviu_locale", value: locale, url: origin }]);
      await page.goto(`${origin}${path}`);
      await page.locator(".workspace-metrics:visible").waitFor();
      assert.equal(await page.locator("html").getAttribute("dir"), locale === "ar" ? "rtl" : "ltr");
      for (const [width, height] of [[280, 568], [320, 700], [390, 844], [768, 900], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, `${role}/${locale} overflows ${width}px by ${overflow}px`);
        assert.equal(await page.locator(".workspace-metric:visible").count(), 4);
        if (role === "broker") {
          const card = page.locator(".dashboard-property-card:visible").first();
          assert.equal(await page.locator(".dashboard-property-card--featured:visible").count(), 1);
          assert.ok(await card.locator(".publication-badge").isVisible());
          assert.equal(await page.locator(".publication-badge").evaluateAll(nodes =>
            nodes.some(node => node.scrollWidth > node.clientWidth + 1)), false);
          assert.ok(await card.locator("img").evaluate((image) => image.complete && image.naturalWidth > 0));
          const featureLayout = await card.evaluate((node) => {
            const cardRect = node.getBoundingClientRect();
            const imageRect = node.querySelector(".dashboard-property-image").getBoundingClientRect();
            const bodyRect = node.querySelector(".dashboard-property-body").getBoundingClientRect();
            return { cardWidth: cardRect.width, imageWidth: imageRect.width, imageTop: imageRect.top, bodyTop: bodyRect.top };
          });
          if (width <= 390) assert.ok(featureLayout.imageWidth >= featureLayout.cardWidth - 2 && featureLayout.imageTop < featureLayout.bodyTop);
          if (width === 1440) assert.ok(featureLayout.imageWidth < featureLayout.cardWidth * .7 && Math.abs(featureLayout.imageTop - featureLayout.bodyTop) < 2);
          const priceOverflow = await card.locator(".dashboard-property-price-amount").evaluateAll((nodes) =>
            nodes.some((node) => node.scrollWidth > node.clientWidth + 1));
          assert.equal(priceOverflow, false, `${locale} price overflows at ${width}px`);
          if (width <= 390) {
            const shareOnImage = await card.evaluate((node) => {
              const image = node.querySelector(".dashboard-property-image")?.getBoundingClientRect();
              const button = node.querySelector(".dashboard-property-action > button")?.getBoundingClientRect();
              return Boolean(image && button && button.left >= image.left && button.right <= image.right && button.top >= image.top && button.bottom <= image.bottom);
            });
            assert.ok(shareOnImage, `${locale} share button should stay within the mobile image at ${width}px`);
          }
        }
        if (role === "broker" && width === 1440 && await page.locator(".workspace-broker-grid--single").count()) {
          const firstCardWidth = await page.locator(".workspace-recent-list > li").first().evaluate((node) => node.getBoundingClientRect().width);
          assert.ok(firstCardWidth >= 1100 && firstCardWidth <= 1400, `Unexpected desktop featured card width: ${firstCardWidth}`);
        }
        if (width === 390 || width === 1440 || (role === "broker" && width === 280)) {
          await page.screenshot({ path: join(tmpdir(), `mapivu-${role}-${locale}-${width}.png`), fullPage: true });
        }
      }
      if (role === "broker") {
        await page.setViewportSize({ width: 390, height: 844 });
        const share = page.locator(".dashboard-property-card").first().locator(".dashboard-property-action > button");
        await share.click();
        assert.ok(await page.locator(".dashboard-property-card dialog[open]").isVisible());
        await page.keyboard.press("Escape");
        const sections = await page.locator(".workspace-dashboard-grid > section").evaluateAll((nodes) =>
          nodes.map((node) => ({ id: node.getAttribute("aria-labelledby"), top: node.getBoundingClientRect().top })));
        const recentTop = sections.find((section) => section.id === "recent-listings-heading")?.top;
        const attentionTop = sections.find((section) => section.id === "attention-heading")?.top;
        assert.ok(recentTop !== undefined && (attentionTop === undefined || attentionTop < recentTop));
        const moreActivity = page.locator(".workspace-activity-more");
        if (await moreActivity.count()) {
          assert.equal(await page.locator(".workspace-activity-row:visible").count(), 3);
          await moreActivity.locator("summary").click();
          assert.equal(await page.locator(".workspace-activity-row:visible").count(), 5);
          await moreActivity.locator("summary").click();
        }
        assert.ok(await page.locator(".workspace-recent-list a[href^='/broker/listings/']").count() > 0);
        const cards = await page.locator(".workspace-recent-list > li").evaluateAll((nodes) =>
          nodes.slice(0, 2).map((node) => ({ top: node.getBoundingClientRect().top, width: node.getBoundingClientRect().width })));
        assert.ok(cards[0].width >= 300 && cards[0].width <= 390, `Unexpected mobile card width: ${cards[0].width}`);
        assert.ok(cards[1].top > cards[0].top, "Mobile property cards should form a readable vertical list");
      } else {
        assert.ok(await page.getByRole("button", { name: locale === "ar" ? "موافقة" : "Approve" }).count() > 0);
        assert.ok(await page.locator(".workspace-admin-decisions li").count() > 0);
      }
    }
    await context.close();
  }
  console.log("Broker/admin dashboard layouts verified in Arabic and English.");
} finally {
  await browser.close();
}
