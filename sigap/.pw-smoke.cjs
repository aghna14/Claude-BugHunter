const { chromium } = require("playwright");
(async () => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--no-sandbox"] });
    console.log("launched channel=chromium");
  } catch (e) {
    console.log("channel chromium failed:", e.message.split("\n")[0]);
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    console.log("launched default");
  }
  const page = await browser.newPage();
  let fired = false;
  page.on("dialog", async (d) => { fired = true; await d.dismiss(); });
  await page.setContent(`<div><img src=x onerror="alert('sigapxss123')"></div>`);
  await page.waitForTimeout(800);
  console.log("dialog fired:", fired);
  await browser.close();
  process.exit(fired ? 0 : 1);
})().catch((e) => { console.error("ERR", e.message); process.exit(2); });