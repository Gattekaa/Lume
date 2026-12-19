import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { strFromU8, unzipSync } from "fflate";

const origin = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  await mkdir("work/screenshots", { recursive: true });
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
    });
    const page = await context.newPage();
    await page.goto(origin);
    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Baixar extensão", exact: true })
      .click();
    await page.waitForURL("**/extension");
    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { name: "Como instalar" }),
    ).toBeVisible();
    const downloading = page.waitForEvent("download");
    await main
      .getByRole("link", { name: "Baixar extensão", exact: true })
      .click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(), "lume-extension.zip");
    const files = unzipSync(await readFile(await download.path()));
    assert.equal(
      JSON.parse(strFromU8(files["lume-extension/manifest.json"]))
        .manifest_version,
      3,
    );
    const config = {};
    runInNewContext(strFromU8(files["lume-extension/config.js"]), config);
    assert.deepEqual(Array.from(config.LUME_EXTENSION_CONFIG.roomOrigins), [
      origin,
    ]);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    assert.deepEqual(
      audit.violations.map((violation) => violation.id),
      [],
    );
    await page.screenshot({
      path: `work/screenshots/extension-download-${width}.png`,
      fullPage: true,
    });
    await context.close();
  }
  console.log(
    "PASS desktop/mobile extension navigation, real ZIP download, unpacked MV3 files, exact app origin, installation guide and accessibility",
  );
} finally {
  await browser.close();
}
