import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
await fs.mkdir("work/screenshots", { recursive: true });
try {
  for (const [name, width, height] of [
    ["desktop", 1440, 1000],
    ["mobile", 390, 844],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    context.setDefaultTimeout(15000);
    // The real clipboard is never changed by this test.
    await context.addInitScript(() => {
      window.copiedInvites = [];
      window.failCopy = false;
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (value) => {
            if (window.failCopy)
              throw new DOMException("Fixture denial", "NotAllowedError");
            window.copiedInvites.push(value);
          },
        },
      });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:3000/new");
    await page.waitForURL("**/room/**");
    await page.getByText("Conectado", { exact: true }).waitFor();
    const navbar = page.getByRole("banner"),
      panel = navbar.getByRole("group", {
        name: "Convide outras pessoas",
        exact: true,
      }),
      input = panel.locator("#room-invite-url");
    await expect(panel).toBeVisible();
    await expect(page.locator("#main #room-invite")).toHaveCount(0);
    const original = await input.inputValue();
    assert.ok(original.startsWith("http://localhost:3000/join/"));
    for (const w of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: w, height });
      if (w < 1024) await expect(input).toBeHidden();
      else await expect(input).toBeVisible();
      await expect(
        panel.getByRole("button", { name: "Copiar link", exact: true }),
      ).toBeInViewport();
      assert.equal(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
        true,
        "navbar and room fit viewport",
      );
      assert.equal(
        await navbar.evaluate((e) => e.getBoundingClientRect().height < 90),
        true,
        "navbar stays in one compact row",
      );
    }
    await page.setViewportSize({ width, height });
    await panel
      .getByRole("button", { name: "Copiar link", exact: true })
      .click();
    await expect(
      panel.getByRole("button", { name: "Copiado", exact: true }),
    ).toBeVisible();
    await expect(panel.getByRole("status")).toContainText(
      "Link copiado. Agora é só enviar.",
    );
    assert.equal(
      await page.evaluate(
        (url) => window.copiedInvites.at(-1) === url,
        original,
      ),
      true,
    );
    await page.screenshot({
      path: `work/screenshots/invite-navbar-${name}.png`,
      fullPage: true,
    });
    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    await guest.goto(original);
    await guest.waitForURL("**/room/**");
    await guest.getByText("Conectado", { exact: true }).waitFor();
    assert.equal(new URL(guest.url()).pathname, new URL(page.url()).pathname);
    await page
      .getByRole("button", { name: "Configurações da sala", exact: true })
      .click();
    await page
      .getByRole("button", {
        name: "Revogar convite e gerar outro",
        exact: true,
      })
      .click();
    await expect.poll(() => input.inputValue()).not.toBe(original);
    await expect(panel.getByRole("status")).toBeEmpty();
    await panel
      .getByRole("button", { name: "Copiar link", exact: true })
      .click();
    const rotated = await input.inputValue();
    assert.equal(
      await page.evaluate(
        (url) => window.copiedInvites.at(-1) === url,
        rotated,
      ),
      true,
    );
    assert.equal(
      (
        await page.request.get(
          "http://localhost:3000/api/invites/" +
            new URL(original).pathname.split("/").pop(),
        )
      ).status(),
      400,
    );
    await page.evaluate(() => (window.failCopy = true));
    await panel.getByRole("button", { name: "Copiado", exact: true }).click();
    const fallback = page.getByRole("dialog", {
      name: "Copiar convite manualmente",
      exact: true,
    });
    await expect(fallback.getByRole("alert")).toContainText(
      "Selecione o link abaixo",
    );
    const manual = fallback.getByRole("textbox", {
      name: "Link para copiar manualmente",
      exact: true,
    });
    await expect(manual).toBeFocused();
    assert.equal(await manual.inputValue(), rotated);
    assert.equal(
      await manual.evaluate(
        (e) => e.selectionStart === 0 && e.selectionEnd === e.value.length,
      ),
      true,
    );
    const box = await fallback.boundingBox();
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= width &&
        box.y + box.height <= height,
      "manual copy fits the viewport",
    );
    await page.keyboard.press("Escape");
    await expect(fallback).toBeHidden();
    await expect(
      panel.getByRole("button", { name: "Copiar link", exact: true }),
    ).toBeFocused();
    if (
      await page
        .getByRole("button", { name: "Fechar", exact: true })
        .isVisible()
    )
      await page.getByRole("button", { name: "Fechar", exact: true }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Sair", exact: true }).click();
    await page.waitForURL("http://localhost:3000/");
    await expect(
      guest.getByRole("group", { name: "Convide outras pessoas", exact: true }),
    ).toHaveCount(0);
    assert.deepEqual(errors, []);
    await guestContext.close();
    await context.close();
    console.log(
      `PASS ${name}: navbar invite, compact copy-only layout, copied feedback, rotation/entry, clipboard fallback and no viewport overflow`,
    );
  }
} finally {
  await browser.close();
}
