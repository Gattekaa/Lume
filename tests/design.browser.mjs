import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
await fs.mkdir("work/screenshots", { recursive: true });
const report = [];
async function audit(page, name) {
  await page.waitForFunction(() => document.title.trim().length > 0);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    ),
    "dark",
    name + " must force dark even with light system preference",
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    name + " overflows",
  );
  await page.screenshot({
    path: `work/screenshots/design-${name}.png`,
    fullPage: true,
  });
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  report.push({
    name,
    violations: result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
  });
  await fs.writeFile("work/design-audit.json", JSON.stringify(report, null, 2));
  console.log(
    name + ": " + result.violations.length + " accessibility violations",
  );
}
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  let page = await context.newPage();
  await page.goto("http://localhost:3000");
  const cta = page.getByRole("link", { name: "Abrir minha sala", exact: true });
  const box = await cta.boundingBox();
  assert.ok(
    box.height >= 44 && box.width > 160,
    "primary CTA must be styled as a usable button",
  );
  await page
    .getByRole("button", { name: "Reproduzir demonstração", exact: true })
    .first()
    .click();
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 0,
  );
  await page
    .getByRole("button", { name: "Pausar demonstração", exact: true })
    .click();
  await audit(page, "home");
  await page.close();
  page = await context.newPage();
  await page.goto("http://localhost:3000/extension");
  await audit(page, "extension");
  page = await context.newPage();
  await page.goto("http://localhost:3000/nonexistent");
  await audit(page, "404");
  page = await context.newPage();
  await page.goto("http://localhost:3000/new");
  await page.waitForURL("**/room/**");
  await page.getByText("Conectado", { exact: true }).waitFor();
  const member = await page.evaluate(() =>
    JSON.parse(
      sessionStorage.getItem(
        `entre:room:${location.pathname.split("/").pop()}`,
      ),
    ),
  );
  await page.close();
  for (const state of ["chat", "people", "settings"]) {
    const roomContext = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    await roomContext.addInitScript(
      (m) =>
        sessionStorage.setItem(`entre:room:${m.roomId}`, JSON.stringify(m)),
      member,
    );
    const roomPage = await roomContext.newPage();
    await roomPage.goto(`http://localhost:3000/room/${member.roomId}`);
    await roomPage.getByText("Conectado", { exact: true }).waitFor();
    if (state === "chat" || state === "people")
      await roomPage
        .getByRole("button", { name: "Mostrar chat", exact: true })
        .click();
    if (state === "people")
      await roomPage
        .getByRole("button", { name: "Pessoas", exact: true })
        .click();
    if (state === "settings")
      await roomPage
        .getByRole("button", { name: "Configurações da sala", exact: true })
        .click();
    await audit(roomPage, "room-" + state);
    await roomContext.close();
  }
  const cleanupContext = await browser.newContext();
  await cleanupContext.addInitScript(
    (m) => sessionStorage.setItem(`entre:room:${m.roomId}`, JSON.stringify(m)),
    member,
  );
  const cleanup = await cleanupContext.newPage();
  await cleanup.goto(`http://localhost:3000/room/${member.roomId}`);
  await cleanup.getByText("Conectado", { exact: true }).waitFor();
  cleanup.once("dialog", (d) => d.accept());
  await cleanup.getByRole("button", { name: "Sair", exact: true }).click();
  await cleanup.waitForURL("http://localhost:3000/");
  await cleanupContext.close();
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });
  const mobile = await mobileContext.newPage();
  await mobile.goto("http://localhost:3000");
  await audit(mobile, "home-mobile");
  const invalidContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });
  const invalid = await invalidContext.newPage();
  await invalid.goto("http://localhost:3000/join/" + "x".repeat(43));
  await invalid
    .getByRole("alert")
    .filter({ hasText: "Convite expirado" })
    .waitFor();
  await audit(invalid, "invite-error-mobile");
  const popupContext = await browser.newContext({
    viewport: { width: 320, height: 620 },
    colorScheme: "light",
  });
  const popup = await popupContext.newPage();
  const html = (await fs.readFile("extension/popup.html", "utf8"))
    .replace(
      /<link\s+rel="stylesheet"\s+href="popup\.css"\s*\/?>/,
      "<style>" +
        (await fs.readFile("extension/popup.css", "utf8")) +
        "</style>",
    )
    .replace('<script src="popup.js"></script>', "");
  await popup.setContent(html);
  await audit(popup, "popup-layout-fixture");
  console.log(JSON.stringify(report, null, 2));
  assert.equal(
    report.reduce((n, r) => n + r.violations.length, 0),
    0,
    "accessibility violations must be fixed",
  );
  console.log(
    "PASS dark theme across routes/states, local preview playback, CTA targets, responsive layout, axe WCAG A/AA",
  );
} finally {
  await browser.close();
}
