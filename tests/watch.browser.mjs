/** Extension bridge fixture with real room authority; no installed extension or provider. */
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const origin = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const contexts = [];
let host;
const errors = [];
async function page() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  contexts.push(context);
  await context.addInitScript(() => {
    window.__roomSockets = [];
    const Native = window.WebSocket;
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args);
        if (String(args[0]).includes("/socket.io"))
          window.__roomSockets.push(this);
      }
    };
  });
  const result = await context.newPage();
  result.on("pageerror", (error) => errors.push(error.message));
  return result;
}
async function connected(page) {
  await page.waitForURL("**/room/**");
  await page.getByText("Conectado", { exact: true }).waitFor();
}
function status(page) {
  return page.getByRole("status", {
    name: "Status da sincronização",
    exact: true,
  });
}
async function command(page, overrides = {}) {
  await page.evaluate(
    (watch) =>
      window.postMessage(
        { source: "entre-extension", type: "command", watch },
        location.origin,
      ),
    {
      content: "https://archive.org/details/lume-fixture",
      position: 5,
      playing: true,
      buffering: false,
      ...overrides,
    },
  );
}
try {
  host = await page();
  await host.goto(origin + "/new");
  await connected(host);
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  const guest = await page();
  await guest.goto(invite);
  await connected(guest);
  for (const member of [host, guest]) {
    await expect(
      member.getByRole("button", { name: "Assistir junto", exact: true }),
    ).toHaveCount(0);
    await expect(
      member.getByRole("button", { name: "Tela", exact: true }),
    ).toHaveCount(0);
    await expect(member.locator("video")).toHaveCount(0);
    await expect(status(member)).toHaveText("Aguardando sincronização");
    await expect(
      member.getByRole("link", { name: "Baixar extensão", exact: true }),
    ).toBeVisible();
  }
  await command(host);
  for (const member of [host, guest])
    await expect(status(member)).toHaveText("Reproduzindo no player externo");
  await command(guest, { playing: false });
  await guest.waitForTimeout(300);
  await expect(status(host)).toHaveText("Reproduzindo no player externo");
  await command(host, { playing: false });
  for (const member of [host, guest])
    await expect(status(member)).toHaveText("Reprodução pausada");
  await command(host, { buffering: true });
  for (const member of [host, guest])
    await expect(status(member)).toHaveText("Carregando no player externo");
  const prior = await guest.evaluate(() => {
    const count = window.__roomSockets.length;
    window.__roomSockets.at(-1).close(4000, "Synchronization status fixture");
    return count;
  });
  await guest.waitForFunction(
    (count) =>
      window.__roomSockets.length > count &&
      window.__roomSockets.at(-1).readyState === WebSocket.OPEN,
    prior,
  );
  await connected(guest);
  await expect(status(guest)).toHaveText("Carregando no player externo");
  const popupOpened = guest.context().waitForEvent("page");
  await guest
    .getByRole("link", { name: "Baixar extensão", exact: true })
    .click();
  const guide = await popupOpened;
  await guide.waitForURL("**/extension");
  await expect(
    guide
      .getByRole("main")
      .getByRole("link", { name: "Baixar extensão", exact: true }),
  ).toBeVisible();
  await expect(
    guide.getByText("Comece pelo player da sala", { exact: true }),
  ).toHaveCount(0);
  await guide.close();
  await expect(guest.getByText("Conectado", { exact: true })).toBeVisible();
  await command(host, { playing: false });
  await mkdir("work/screenshots", { recursive: true });
  for (const width of [1440, 390, 320]) {
    await guest.setViewportSize({ width, height: 900 });
    await expect(status(guest)).toHaveText("Reprodução pausada");
    assert.deepEqual(
      await guest.evaluate(() => ({
        x: document.documentElement.scrollWidth > innerWidth,
        y: document.documentElement.scrollHeight > innerHeight,
      })),
      { x: false, y: false },
    );
    await expect(
      guest.getByRole("link", { name: "Baixar extensão", exact: true }),
    ).toBeInViewport();
    await guest.screenshot({
      path: `work/screenshots/synchronization-status-${width}.png`,
    });
  }
  const audit = await new AxeBuilder({ page: guest })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((violation) => violation.id),
    [],
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS no room tabs or test player; extension playback status, guest authority, reconnect, download without leaving, responsive layout and accessibility",
  );
} finally {
  if (host && new URL(host.url()).pathname.startsWith("/room/")) {
    host.on("dialog", (dialog) => dialog.accept());
    await host.getByRole("button", { name: "Sair", exact: true }).click();
    await host.waitForURL(origin + "/");
  }
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
