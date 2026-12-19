import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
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
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    // Explicit device fixture: validates UI/constraints without using personal device names.
    await context.addInitScript(() => {
      window.micCalls = [];
      const native = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        window.micCalls.push(constraints);
        return native({ audio: true });
      };
      navigator.mediaDevices.enumerateDevices = async () =>
        Array.from({ length: 20 }, (_, i) => ({
          kind: "audioinput",
          deviceId: `fixture-${i + 1}`,
          groupId: "test",
          label:
            i === 0
              ? "Microfone USB para testes"
              : i === 1
                ? "Interface de áudio USB com uma identificação longa para validar quebra de linha no menu"
                : `Entrada de áudio ${i + 1}`,
        }));
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:3000/new");
    await page.waitForURL("**/room/**");
    await page.getByText("Conectado", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Microfone", exact: true }).click();
    const combo = page.getByRole("combobox", {
      name: "Dispositivo de entrada",
      exact: true,
    });
    await expect(combo).toContainText("Padrão do sistema");
    await combo.focus();
    await combo.press("Space");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(combo).toBeFocused();
    assert.equal(
      await combo.evaluate((e) => !!e.closest("[inert]")),
      false,
      "closing restores background interactivity",
    );
    assert.equal(
      await page.evaluate(() => window.micCalls.length),
      0,
      "opening/selecting must not activate microphone",
    );
    await page
      .getByRole("button", { name: "Ligar microfone", exact: true })
      .click();
    await page.getByRole("button", { name: "Mutar", exact: true }).click();
    await combo.focus();
    await combo.press("Space");
    await expect(page.getByRole("option")).toHaveCount(21);
    await expect(
      page.getByRole("option", { name: "Padrão do sistema", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("End");
    await expect(
      page.getByRole("option", { name: "Entrada de áudio 20", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(combo).toContainText("Entrada de áudio 20");
    assert.equal(
      await page.evaluate(() => window.micCalls.length),
      1,
      "selection while muted must not capture audio",
    );
    await page
      .getByRole("button", { name: "Ligar microfone", exact: true })
      .click();
    await expect
      .poll(() => page.evaluate(() => window.micCalls.length))
      .toBe(2);
    assert.equal(
      await page.evaluate(() => window.micCalls[1].audio.deviceId.exact),
      "fixture-20",
      "selected device reaches media API",
    );
    await page.getByRole("button", { name: "Mutar", exact: true }).click();
    await combo.focus();
    await combo.press("Space");
    await expect(
      page.getByRole("option", { name: "Entrada de áudio 20", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Home");
    await expect(
      page.getByRole("option", { name: "Padrão do sistema", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(combo).toContainText("Padrão do sistema");
    await combo.press("Space");
    await expect(
      page.getByRole("option", { name: "Padrão do sistema", exact: true }),
    ).toBeFocused();
    await page.keyboard.type("Microfone USB");
    await expect(
      page.getByRole("option", {
        name: "Microfone USB para testes",
        exact: true,
      }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(combo).toContainText("Microfone USB para testes");
    await combo.click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await page
      .getByRole("option", {
        name: "Interface de áudio USB com uma identificação longa para validar quebra de linha no menu",
        exact: true,
      })
      .click();
    await expect(combo).toContainText("Interface de áudio USB");
    await combo.click();
    const list = page.getByRole("listbox");
    await expect(list).toBeVisible();
    assert.equal(
      await list.evaluate((e) => getComputedStyle(e).backgroundColor),
      "rgb(32, 36, 40)",
      "popup uses app dark surface",
    );
    const box = await list.boundingBox();
    assert.ok(
      box.x >= 0 && box.x + box.width <= width,
      "popup stays within viewport",
    );
    assert.ok(box.height <= 320, "long device list scrolls");
    await page.screenshot({
      path: `work/screenshots/select-${name}.png`,
      fullPage: true,
    });
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    await fs.writeFile(
      `work/select-audit-${name}.json`,
      JSON.stringify(result.violations, null, 2),
    );
    assert.deepEqual(
      result.violations.map((v) => v.id),
      [],
      "open selector has no automated accessibility violations",
    );
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${name}: dark popup, keyboard/typeahead, Escape/focus, device selection without mic activation, long labels/list and axe`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
