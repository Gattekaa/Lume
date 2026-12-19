import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
await fs.mkdir("work/screenshots", { recursive: true });
try {
  for (const [name, width, height] of [
    ["desktop", 1440, 1000],
    ["mobile", 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:3000");
    await page.getByRole("heading", { name: /Uma sala.*Só vocês/ }).waitFor();
    assert.equal(
      await page.locator('a[href="/account"],a[href="/dashboard"]').count(),
      0,
      "no account navigation",
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `${name} landing overflows`,
    );
    await page.screenshot({
      path: `work/screenshots/landing-${name}.png`,
      fullPage: true,
    });
    let creations = 0;
    page.on("request", (r) => {
      if (
        r.method() === "POST" &&
        r.url() === "http://localhost:3000/api/rooms"
      )
        creations++;
    });
    await page.getByRole("link", { name: "Abrir minha sala" }).click();
    await page.waitForURL("**/room/**");
    assert.equal(creations, 1, "one click creates exactly one room");
    assert.equal(await page.getByLabel("Seu nome de exibição").count(), 0);
    const invite = await page.evaluate(() =>
      sessionStorage.getItem(
        `entre:invite:${location.pathname.split("/").pop()}`,
      ),
    );
    const guest = await browser.newPage();
    guest.on("pageerror", (e) => errors.push(e.message));
    await guest.addInitScript(() => {
      window.mediaRequests = 0;
      for (const method of ["getUserMedia", "getDisplayMedia"]) {
        const original = navigator.mediaDevices?.[method]?.bind(
          navigator.mediaDevices,
        );
        if (original)
          navigator.mediaDevices[method] = (...args) => {
            window.mediaRequests++;
            return original(...args);
          };
      }
    });
    await guest.goto(`http://localhost:3000/join/${invite}`);
    await guest.waitForURL("**/room/**");
    await guest.getByText("Conectado", { exact: true }).waitFor();
    await guest.getByText("2 pessoas", { exact: true }).waitFor();
    await guest.goto(`http://localhost:3000/join/${invite}`);
    await guest.waitForURL("**/room/**");
    await guest.getByText("Conectado", { exact: true }).waitFor();
    await guest.getByText("2 pessoas", { exact: true }).waitFor();
    assert.equal(await guest.getByLabel("Seu nome de exibição").count(), 0);
    assert.equal(
      await guest.evaluate(() => window.mediaRequests),
      0,
      "direct entry must not request microphone or capture",
    );

    await page.getByText("Conectado", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `${name} room overflows`,
    );
    await page
      .getByRole("button", { name: "Mostrar chat", exact: true })
      .click();
    await guest
      .getByRole("button", { name: "Mostrar chat", exact: true })
      .click();
    await page
      .getByLabel("Mensagem", { exact: true })
      .fill("<script>safe text</script>");
    await page.getByRole("button", { name: "Enviar mensagem" }).click();
    await page
      .getByText("<script>safe text</script>", { exact: true })
      .waitFor();
    await guest
      .getByText("<script>safe text</script>", { exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Pessoas" }).click();
    await page.getByText("Anfitrião (você)").waitFor();
    await page.getByRole("button", { name: "Configurações da sala" }).click();
    await page
      .getByRole("button", { name: "Revogar convite e gerar outro" })
      .waitFor();
    await page.screenshot({
      path: `work/screenshots/room-${name}.png`,
      fullPage: true,
    });
    await guest.getByRole("button", { name: "Sair", exact: true }).click();
    await guest.waitForURL("http://localhost:3000/");
    assert.equal(
      await guest.evaluate(
        () =>
          Object.keys(sessionStorage).filter(
            (k) => k.startsWith("entre:room:") || k.startsWith("entre:joined:"),
          ).length,
      ),
      0,
      "guest exit forgets credentials",
    );
    if (width < 1024) {
      await page.getByRole("button", { name: "Fechar", exact: true }).click();
      await page
        .getByRole("button", { name: "Fechar chat", exact: true })
        .click();
    }
    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Sair", exact: true }).click();
    await page.waitForURL("http://localhost:3000/");
    assert.equal(
      await page.evaluate(
        () =>
          Object.keys(sessionStorage).filter(
            (k) => k.startsWith("entre:room:") || k.startsWith("entre:invite:"),
          ).length,
      ),
      0,
      "host exit forgets room",
    );
    assert.equal(
      (
        await page.request.get(`http://localhost:3000/api/invites/${invite}`)
      ).status(),
      400,
      "closed room invite no longer works",
    );
    await guest.close();
    await page.close();
  }
  const invalid = await browser.newPage();
  for (const route of ["account", "dashboard"])
    assert.equal(
      (await invalid.goto(`http://localhost:3000/${route}`)).status(),
      404,
      "account pages removed",
    );
  await invalid.goto("http://localhost:3000/join/" + "x".repeat(43));
  await invalid
    .getByRole("alert")
    .filter({ hasText: "Convite expirado" })
    .waitFor();
  await invalid.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS desktop/mobile landing + real create/chat/settings, no overflow or page errors",
  );
} finally {
  await browser.close();
}
