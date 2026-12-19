import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("https://archive.org/details/BigBuckBunny_328", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page.waitForTimeout(7000);
  console.log(
    JSON.stringify(
      await page.evaluate(() => ({
        url: location.href,
        title: document.title,
        text: document.body.innerText.slice(0, 400),
        videos: [...document.querySelectorAll("video")].map((v) => ({
          tag: v.tagName,
          ready: v.readyState,
          controls: v.controls,
        })),
        frames: [...document.querySelectorAll("iframe")].map((f) => f.src),
      })),
    ),
  );
} finally {
  await browser.close();
}
