import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const clip = (await readFile("public/test-pattern.webm")).toString("base64");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage();
  await p.route("https://archive.org/details/entre-fixture", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<video src="data:video/webm;base64,${clip}" muted></video>`,
    }),
  );
  await p.goto("https://archive.org/details/entre-fixture");
  await p.evaluate(() => {
    window.messages = [];
    window.chrome = {
      runtime: {
        sendMessage: async (m) => window.messages.push(m),
        onMessage: { addListener: (f) => (window.listener = f) },
      },
    };
  });
  await p.addScriptTag({
    content: await readFile("extension/player.js", "utf8"),
  });
  await p.waitForFunction(
    () => document.querySelector("video").readyState >= 2,
    {},
    { timeout: 10000 },
  );
  await p.evaluate(() =>
    window.listener({
      type: "state",
      controller: false,
      serverNow: Date.now(),
      watch: {
        seq: 2,
        content: location.origin + location.pathname,
        position: 5,
        playing: true,
        buffering: false,
        updatedAt: Date.now(),
      },
    }),
  );
  await p.waitForFunction(
    () => document.querySelector("video").currentTime >= 5,
  );
  assert.equal(
    await p.evaluate(() => window.messages.length),
    0,
    "applying state must not echo commands",
  );
  await p.evaluate(() =>
    window.listener({
      type: "state",
      controller: false,
      serverNow: Date.now(),
      watch: {
        seq: 1,
        content: location.origin + location.pathname,
        position: 0,
        playing: false,
        buffering: false,
        updatedAt: Date.now(),
      },
    }),
  );
  await p.waitForTimeout(700);
  assert.ok(
    await p.locator("video").evaluate((v) => v.currentTime > 5),
    "out of order state ignored",
  );
  await p.evaluate(() =>
    window.listener({
      type: "state",
      controller: true,
      serverNow: Date.now(),
      watch: {
        seq: 3,
        content: location.origin + location.pathname,
        position: 5,
        playing: false,
        buffering: false,
        updatedAt: Date.now(),
      },
    }),
  );
  await p.waitForTimeout(900);
  await p.locator("video").evaluate((v) => v.pause());
  await p.waitForFunction(() =>
    window.messages.some((m) => m.type === "command"),
  );
  await p.evaluate(() => window.listener({ type: "disconnect" }));
  assert.equal(await p.locator("video").evaluate((v) => v.playbackRate), 1);
  console.log(
    "PASS experimental adapter fixture: apply playback, suppress echo, reject old sequence, controller commands, disconnect",
  );
} finally {
  await browser.close();
}
