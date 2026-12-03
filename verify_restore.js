/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const consoleMsgs = [];
  page.on("console", (msg) => consoleMsgs.push(`[${msg.type()}] ${msg.text()}`));
  page.on("pageerror", (err) => consoleMsgs.push("PAGEERROR: " + err.message));

  await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
  await page.waitForSelector(".leaflet-container", { timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "verify_restore_1.png" });

  const controlVisible = await page.locator("text=Overlay controller").isVisible();
  console.log("RESULT_controlVisible=" + controlVisible);
  console.log("RESULT_console=\n" + consoleMsgs.join("\n"));
  await browser.close();
})();
