import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
await fs.mkdir("work/screenshots", { recursive: true });
try {
  for (const [name, width, height] of [
    ["desktop", 1440, 1000],
    ["mobile", 390, 844],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      permissions: ["microphone"],
      reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      window.micCalls = [];
      window.micStreams = [];
      const native = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.enumerateDevices = async () =>
        ["Microfone USB", "Microfone indisponível"].map((label, i) => ({
          kind: "audioinput",
          deviceId: i ? "denied" : "usb",
          label,
          groupId: "fixture",
        }));
      navigator.mediaDevices.getUserMedia = async (options) => {
        window.micCalls.push(options);
        if (options.audio?.deviceId?.exact === "denied")
          throw new DOMException("Fixture denial", "NotAllowedError");
        const stream = await native({ audio: true });
        window.micStreams.push(stream);
        return stream;
      };
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:3000/new");
    await page.waitForURL("**/room/**");
    await page.getByText("Conectado", { exact: true }).waitFor();
    await expect(
      page.getByText("Sem gravação · Uma pessoa apresenta por vez", {
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Conexões de mídia")).toHaveCount(0);
    await expect(
      page.getByText(
        "Algumas redes podem impedir áudio e tela. O chat e o player continuam disponíveis.",
        { exact: true },
      ),
    ).toHaveCount(0);
    const trigger = page
        .getByRole("toolbar")
        .getByRole("button", { name: "Microfone", exact: true }),
      dialog = page.getByRole("dialog", { name: "Microfone", exact: true }),
      combo = page.getByRole("combobox", {
        name: "Dispositivo de entrada",
        exact: true,
      });
    await trigger.click();
    await expect(dialog).toBeVisible();
    assert.equal(await page.evaluate(() => window.micCalls.length), 0);
    await combo.click();
    await page
      .getByRole("option", { name: "Microfone USB", exact: true })
      .click();
    await expect(dialog).toBeVisible();
    assert.equal(
      await page.evaluate(() => window.micCalls.length),
      0,
      "selecting while off must not capture",
    );
    await page
      .getByRole("button", { name: "Ligar microfone", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Mutar", exact: true }),
    ).toBeVisible();
    assert.equal(
      await page.evaluate(() => window.micCalls[0].audio.deviceId.exact),
      "usb",
    );
    await combo.click();
    await page
      .getByRole("option", { name: "Padrão do sistema", exact: true })
      .click();
    await expect
      .poll(() => page.evaluate(() => window.micStreams.length))
      .toBe(2);
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.micStreams[0]
            .getTracks()
            .every((t) => t.readyState === "ended"),
        ),
      )
      .toBe(true);
    assert.equal(
      await page.evaluate(() => window.micCalls[1].audio),
      true,
      "switch to system default replaces active capture",
    );
    await combo.click();
    await page
      .getByRole("option", { name: "Microfone indisponível", exact: true })
      .click();
    await expect(combo).toContainText("Padrão do sistema");
    assert.equal(
      await page.evaluate(
        () => window.micStreams[1].getAudioTracks()[0].readyState,
      ),
      "live",
      "denied replacement preserves current voice",
    );
    await expect(
      page.getByRole("button", { name: "Mutar", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Mutar", exact: true }).click();
    await page.waitForFunction(() =>
      window.micStreams.every((s) =>
        s.getTracks().every((t) => t.readyState === "ended"),
      ),
    );
    await combo.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(combo).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await expect(dialog).toBeVisible();
    await page.locator("header").click({ position: { x: 4, y: 4 } });
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Tela cheia", exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.id === "main");
    await trigger.click();
    await expect(dialog).toBeVisible();
    assert.equal(
      await dialog.evaluate((e) => document.fullscreenElement.contains(e)),
      true,
      "popover stays inside native fullscreen",
    );
    await combo.click();
    await expect(page.getByRole("listbox")).toBeVisible();
    assert.equal(
      await page
        .getByRole("listbox")
        .evaluate((e) => document.fullscreenElement.contains(e)),
      true,
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(3000);
    await expect(page.getByRole("toolbar")).toHaveCSS("opacity", "1");
    const box = await dialog.boundingBox();
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= width &&
        box.y + box.height <= height,
      "popover fits viewport",
    );
    await page.screenshot({ path: `work/screenshots/microphone-${name}.png` });
    await page
      .getByRole("button", { name: "Fechar microfone", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Sair da tela cheia", exact: true })
      .click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Sair", exact: true }).click();
    await page.waitForURL("http://localhost:3000/");
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${name}: microphone popover in player/fullscreen, no capture on open, device switching/denial, track release, nested Escape, outside dismissal and viewport fit`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
