import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [],
  errors = [];
let host;
await fs.mkdir("work/screenshots", { recursive: true });
async function enter(url, options = {}, fallback = false) {
  const c = await browser.newContext(options);
  if (fallback)
    await c.addInitScript(() =>
      Object.defineProperty(document, "fullscreenEnabled", {
        get: () => false,
      }),
    );
  contexts.push(c);
  c.setDefaultTimeout(15000);
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.waitForURL("**/room/**");
  await p.getByText("Conectado", { exact: true }).waitFor();
  await expect(p.locator("#room-sidebar")).toBeHidden();
  return p;
}
async function send(text) {
  await host.getByLabel("Mensagem", { exact: true }).fill(text);
  await host
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await expect(
    host.getByRole("log", { name: "Mensagens da sala", exact: true }),
  ).toContainText(text);
}
const previews = (p) =>
  p.getByRole("log", { name: "Novas mensagens", exact: true });
try {
  host = await enter("http://localhost:3000/new", {
    viewport: { width: 1440, height: 900 },
  });
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  await host.getByRole("button", { name: "Mostrar chat", exact: true }).click();
  await send("Histórico anterior à entrada");
  const guest = await enter(invite, { viewport: { width: 1440, height: 900 } });
  await expect(previews(guest)).toHaveCount(0);
  await guest.clock.install();
  await guest.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await expect(guest.locator("#room-sidebar")).toBeHidden();
  await send("Primeira mensagem ao vivo");
  await expect(previews(guest)).toContainText("Primeira mensagem ao vivo");
  await expect(guest.getByLabel("Mensagem", { exact: true })).toBeHidden();
  await guest.clock.fastForward(4000);
  await send("Segunda mensagem ao vivo");
  await expect(guest.locator("[data-chat-preview]")).toHaveCount(2);
  await guest.clock.fastForward(2200);
  await expect(previews(guest)).not.toContainText("Primeira mensagem ao vivo");
  await expect(previews(guest)).toContainText("Segunda mensagem ao vivo");
  await guest.clock.fastForward(4000);
  await expect(previews(guest)).toHaveCount(0);
  await expect(guest.locator("#room-sidebar")).toBeHidden();
  await guest.getByRole("region", { name: "Palco principal" }).hover();
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await expect(
    guest.getByRole("log", { name: "Mensagens da sala", exact: true }),
  ).toContainText("Primeira mensagem ao vivo");
  await guest.getByLabel("Mensagem", { exact: true }).fill("Rascunho");
  await send("Mensagem com chat aberto");
  await expect(previews(guest)).toHaveCount(0);
  await guest.clock.fastForward(12000);
  await expect(guest.locator("#room-sidebar")).toBeVisible();
  await expect(guest.getByLabel("Mensagem", { exact: true })).toHaveValue(
    "Rascunho",
  );
  await guest.getByRole("button", { name: "Fechar chat", exact: true }).click();
  await expect(previews(guest)).toHaveCount(0);
  for (let i = 0; i < 4; i++) await send(`Aviso de sequência ${i}`);
  await expect(guest.locator("[data-chat-preview]")).toHaveCount(3);
  await expect(previews(guest)).not.toContainText("Aviso de sequência 0");
  await expect(previews(guest)).toContainText("Aviso de sequência 3");
  assert.equal(
    await previews(guest).evaluate((e) => getComputedStyle(e).pointerEvents),
    "none",
    "notifications must not intercept player controls",
  );
  await guest.screenshot({ path: "work/screenshots/chat-live-previews.png" });
  await guest.getByRole("region", { name: "Palco principal" }).hover();
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await expect(previews(guest)).toHaveCount(0);
  await guest.getByRole("button", { name: "Fechar chat", exact: true }).click();
  await expect(previews(guest)).toHaveCount(0);
  await guest.getByRole("region", { name: "Palco principal" }).hover();
  await guest
    .getByRole("button", { name: "Sair da tela cheia", exact: true })
    .click();
  await guest.reload();
  await guest.getByText("Conectado", { exact: true }).waitFor();
  await expect(guest.locator("#room-sidebar")).toBeHidden();
  await expect(previews(guest)).toHaveCount(0);
  console.log(
    "PASS desktop: opt-in pinned chat, live-only previews, independent expiry, bounded burst, no old-message replay, no pointer interception",
  );
  const mobile = await enter(
    invite,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    true,
  );
  await mobile
    .getByRole("button", { name: /^(Tela cheia|Expandir palco)$/ })
    .click();
  await expect(mobile.locator("[data-room-surface]")).toHaveAttribute(
    "data-rotated",
    "true",
  );
  // Use a second sender so the prior burst's rate limit remains unchanged.
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await guest
    .getByLabel("Mensagem", { exact: true })
    .fill("Mensagem para o celular");
  await guest
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await expect(previews(mobile)).toContainText("Mensagem para o celular");
  const box = await previews(mobile).boundingBox();
  assert.ok(
    box &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= 391 &&
      box.y + box.height <= 845,
    "preview fits rotated mobile viewport",
  );
  await mobile
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await expect(previews(mobile)).toHaveCount(0);
  await mobile
    .getByLabel("Mensagem", { exact: true })
    .fill("Chat fixo no celular");
  await mobile
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await expect(
    mobile.getByRole("log", { name: "Mensagens da sala", exact: true }),
  ).toContainText("Chat fixo no celular");
  await mobile
    .getByRole("button", { name: "Fechar chat", exact: true })
    .click();
  await expect(previews(mobile)).toHaveCount(0);
  await mobile.screenshot({ path: "work/screenshots/chat-closed-mobile.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS touch portrait/horizontal: closed by default, transient received messages, explicit pin/unpin and no replay of own/history messages",
  );
} finally {
  if (host && !host.isClosed()) {
    host.once("dialog", (d) => d.accept());
    await host
      .getByRole("button", { name: "Sair", exact: true })
      .click()
      .catch(() => {});
  }
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
}
